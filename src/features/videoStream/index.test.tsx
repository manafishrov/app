// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import { CameraFeedback, VideoStream } from './index';
import { VideoSessionProvider } from './Session';

vi.mock('@manafishrov/ui/link', () => ({ Link: (): null => null }));
vi.mock('@/lib/log', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }));
vi.mock('@/features/detection/mobileCapture', () => ({ registerDetectionVideo: vi.fn() }));
vi.mock('@/tauri/recording', () => ({}));

const RETRY_WINDOW_MS = 10_000;
const SIGNALING_TIMEOUT_MS = 15_000;
const RETRY_DELAY_MS = 3000;
const SIGNALING_ATTEMPTS_AFTER_TIMEOUT = 2;
const ATTEMPTS_AFTER_ONE_RETRY = 2;
const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

afterEach(() => {
  dispose();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('shows video as unsupported instead of crashing when WebRTC is unavailable', () => {
  vi.useFakeTimers();
  // WebKitGTK without the GStreamer webrtc plugin throws this from the constructor.
  // oxlint-disable-next-line prefer-arrow-callback -- Called with `new`, so it cannot be an arrow.
  const construct = vi.fn(function RTCPeerConnection(): never {
    throw new DOMException('The operation is not supported.', 'NotSupportedError');
  });
  vi.stubGlobal('RTCPeerConnection', construct);

  dispose = render(
    () => (
      <VideoSessionProvider>
        <VideoStream />
        <CameraFeedback />
      </VideoSessionProvider>
    ),
    host,
  );

  expect(host.querySelector('video')).not.toBeNull();
  // The session finishes any recording before it opens a connection.
  return vi.advanceTimersByTimeAsync(RETRY_WINDOW_MS).then(() => {
    expect(host.textContent).toContain('Video is not supported on this system.');
    expect(host.textContent).not.toContain('Retry');
    expect(construct).toHaveBeenCalledOnce();
  });
});

const stubPeerConnection = (): void => {
  // oxlint-disable-next-line prefer-arrow-callback -- Called with `new`, so it cannot be an arrow.
  const construct = vi.fn(function RTCPeerConnection(): object {
    return {
      addTransceiver: (): object => ({ receiver: {} }),
      close: vi.fn(),
      createOffer: (): Promise<{ sdp: string; type: 'offer' }> =>
        Promise.resolve({ sdp: 'offer', type: 'offer' }),
      setLocalDescription: (): Promise<void> => Promise.resolve(),
    };
  });
  vi.stubGlobal('RTCPeerConnection', construct);
  vi.stubGlobal('RTCRtpReceiver', { getCapabilities: (): null => null });
};

// Like a request sent over Wi-Fi to the tethered ROV: no answer until aborted.
const hangUntilAborted = (_url: string, init: RequestInit): Promise<Response> =>
  new Promise((_resolve, reject) => {
    if (init.signal) {
      init.signal.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'));
      });
    }
  });

it('retries a signaling request that never gets an answer', () => {
  vi.useFakeTimers();
  stubPeerConnection();
  const request = vi.fn(hangUntilAborted);
  vi.stubGlobal('fetch', request);

  dispose = render(
    () => (
      <VideoSessionProvider>
        <VideoStream />
      </VideoSessionProvider>
    ),
    host,
  );

  return vi
    .advanceTimersByTimeAsync(0)
    .then(() => {
      expect(request).toHaveBeenCalledOnce();
      return vi.advanceTimersByTimeAsync(SIGNALING_TIMEOUT_MS + RETRY_DELAY_MS);
    })
    .then(() => {
      expect(request).toHaveBeenCalledTimes(SIGNALING_ATTEMPTS_AFTER_TIMEOUT);
    });
});

it('keeps the camera status steady while it retries in the background', () => {
  vi.useFakeTimers();
  stubPeerConnection();
  // The first attempt fails at once; the retry is still waiting for an answer.
  const request = vi
    .fn(hangUntilAborted)
    .mockRejectedValueOnce(new TypeError('Network request failed'));
  vi.stubGlobal('fetch', request);

  dispose = render(
    () => (
      <VideoSessionProvider>
        <VideoStream />
        <CameraFeedback />
      </VideoSessionProvider>
    ),
    host,
  );

  return vi
    .advanceTimersByTimeAsync(0)
    .then(() => {
      expect(host.textContent).toContain('Video unavailable');
      return vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);
    })
    .then(() => {
      expect(request).toHaveBeenCalledTimes(ATTEMPTS_AFTER_ONE_RETRY);
      expect(host.textContent).toContain('Video unavailable');
      expect(host.textContent).not.toContain('Connecting to camera');
      expect(host.textContent).not.toContain('Retry');
      // WebKit's play placeholder must not show through the status.
      expect(host.querySelector<HTMLVideoElement>('video[style*="opacity: 0"]')).not.toBeNull();
    });
});
