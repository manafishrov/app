// @vitest-environment happy-dom
/* oxlint-disable max-statements -- Check the source replacement gate in one lifecycle. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createWebRTCConnection } from './stream';

vi.mock('@/lib/log', () => ({ logInfo: vi.fn() }));
vi.mock('@/stores/config', () => ({
  configStore: {
    ipAddress: '192.168.1.2',
    webrtcSignalingApiPort: 8080,
    webrtcSignalingApiPath: '/offer',
  },
}));
class TestPeer {
  static instances: TestPeer[] = [];
  closed = false;
  transceiver = { receiver: {} };
  description: RTCSessionDescriptionInit = { type: 'offer', sdp: 'test' };
  constructor() {
    TestPeer.instances.push(this);
  }
  addTransceiver(): { receiver: object } {
    return this.transceiver;
  }
  createOffer(): Promise<RTCSessionDescriptionInit> {
    return Promise.resolve(this.description);
  }
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void> {
    this.description = description;
    return Promise.resolve();
  }
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void> {
    this.description = description;
    return Promise.resolve();
  }
  close(): void {
    this.closed = true;
  }
}
const REPLACED_PEERS = 2;
let cleanup = (): void => {
  vi.unstubAllGlobals();
};
beforeEach(() => {
  TestPeer.instances = [];
  vi.stubGlobal('RTCPeerConnection', TestPeer);
  vi.stubGlobal('RTCRtpReceiver', {});
  vi.stubGlobal(
    'fetch',
    vi.fn<() => Promise<Response>>().mockResolvedValue(new Response('answer')),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const peer = (): TestPeer => {
  const [first] = TestPeer.instances;
  if (!first) {
    throw new Error('Peer missing');
  }
  return first;
};
it('retains the old source until recording finalization completes, then replaces it once', () => {
  let finishRecording: () => void = vi.fn();
  const saving = new Promise<void>((resolve) => {
    finishRecording = resolve;
  });
  const beforeReplace = vi
    .fn<() => Promise<void>>()
    .mockResolvedValueOnce()
    .mockReturnValue(saving);
  const connection = createWebRTCConnection(
    () => document.createElement('video'),
    { setIsLoading: vi.fn(), setHasError: vi.fn(), setIsUnsupported: vi.fn() },
    beforeReplace,
  );
  cleanup = connection.dispose;
  connection.setup();
  return vi
    .waitFor(() => {
      expect(TestPeer.instances).toHaveLength(1);
    })
    .then(() => {
      connection.setup();
      connection.setup();
      expect(peer().closed).toBe(false);
      expect(TestPeer.instances).toHaveLength(1);
      finishRecording();
      return vi.waitFor(() => {
        expect(peer().closed).toBe(true);
        expect(TestPeer.instances).toHaveLength(REPLACED_PEERS);
      });
    });
});
it('does not reconnect if disposed while the recorder is still saving', () => {
  let finishRecording: () => void = vi.fn();
  const saving = new Promise<void>((resolve) => {
    finishRecording = resolve;
  });
  const connection = createWebRTCConnection(
    () => document.createElement('video'),
    { setIsLoading: vi.fn(), setHasError: vi.fn(), setIsUnsupported: vi.fn() },
    () => saving,
  );
  cleanup = connection.dispose;
  connection.setup();
  connection.dispose();
  finishRecording();
  return saving.then(() => {
    expect(TestPeer.instances).toHaveLength(0);
  });
});
