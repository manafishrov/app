import { logError, logInfo } from '@/lib/log';
import { configStore } from '@/stores/config';
import { setRecordingStore } from '@/stores/recording';

const RETRY_DELAY_MS = 3000;
// Long enough for go2rtc to start the camera before it answers.
const SIGNALING_TIMEOUT_MS = 15_000;
// Cap how far the receiver's jitter buffer is allowed to grow, since left unbounded the browser lets it balloon under transient jitter and never fully re-tightens, so latency creeps up over a connection's life instead of recovering.
// A low cap forces the browser to keep catching up to near-live, trading occasional stutter for bounded latency.
const JITTER_BUFFER_TARGET_MS = 50;
const ICE_RECONNECT_STATES = new Set<RTCIceConnectionState>(['failed', 'disconnected', 'closed']);

type WebRTCConnection = { dispose: () => void; setup: () => void };
type WebRTCState = {
  disposed: boolean;
  attempt: number;
  peerConnection?: RTCPeerConnection;
  retryTimeout?: ReturnType<typeof setTimeout>;
};
type UiHandlers = {
  setHasError: (hasError: boolean) => unknown;
  setIsLoading: (isLoading: boolean) => unknown;
  setIsUnsupported: (isUnsupported: boolean) => unknown;
};
type StreamOffer = { sdp: string; type: 'offer' };
type ConnectContext = {
  getVideo: () => HTMLVideoElement | undefined;
  handlers: UiHandlers;
  setup: () => void;
  state: WebRTCState;
};

const ignoreRejection = (): void => {
  Number.isNaN(Number.NaN);
};
const describeError = (error: unknown): string =>
  error instanceof Error ? `${error.name}: ${error.message}` : String(error);
const clearRetryTimeout = (state: WebRTCState): void => {
  if (!('retryTimeout' in state)) {
    return;
  }
  clearTimeout(state.retryTimeout);
  delete state.retryTimeout;
};
const closePeerConnection = (state: WebRTCState): void => {
  if (!('peerConnection' in state)) {
    return;
  }
  const connection = state.peerConnection;
  delete state.peerConnection;
  connection.close();
};
const scheduleRetry = (state: WebRTCState, setup: () => void): void => {
  clearRetryTimeout(state);
  state.retryTimeout = setTimeout(setup, RETRY_DELAY_MS);
};
const getSignalingUrl = (): string => {
  const { ipAddress, webrtcSignalingApiPath, webrtcSignalingApiPort } = configStore;
  if (!ipAddress || !webrtcSignalingApiPort || !webrtcSignalingApiPath) {
    return '';
  }
  return `http://${ipAddress}:${webrtcSignalingApiPort}${webrtcSignalingApiPath}`;
};
const attachVideoStream = (
  getVideo: () => HTMLVideoElement | undefined,
  stream: MediaStream | undefined,
  handlers: UiHandlers,
): void => {
  const video = getVideo();
  if (!video || !stream) {
    return;
  }
  const onPlaying = (): void => {
    handlers.setIsLoading(false);
    handlers.setHasError(false);
    video.removeEventListener('playing', onPlaying);
  };
  video.srcObject = stream;
  video.addEventListener('playing', onPlaying);
};
// Pin the offer to one H.264 codec; WebKitGTK drops RTP when it offers several.
const selectH264Codec = (codecs: RTCRtpCodec[]): RTCRtpCodec | undefined => {
  const h264 = codecs.filter((codec) => codec.mimeType.toLowerCase() === 'video/h264');
  const preferred = h264.find((codec) =>
    (codec.sdpFmtpLine ?? '').includes('packetization-mode=1'),
  );
  return preferred ?? h264[0];
};
const preferH264 = (transceiver: RTCRtpTransceiver): void => {
  if (
    typeof RTCRtpReceiver.getCapabilities !== 'function' ||
    typeof transceiver.setCodecPreferences !== 'function'
  ) {
    return;
  }
  const capabilities = RTCRtpReceiver.getCapabilities('video');
  if (!capabilities) {
    return;
  }
  const codec = selectH264Codec(capabilities.codecs);
  if (codec) {
    transceiver.setCodecPreferences([codec]);
  }
};
const capJitterBuffer = (transceiver: RTCRtpTransceiver): void => {
  const { receiver } = transceiver;
  if (!('jitterBufferTarget' in receiver)) {
    return;
  }
  receiver.jitterBufferTarget = JITTER_BUFFER_TARGET_MS;
};
const createOffer = (connection: RTCPeerConnection): Promise<StreamOffer> =>
  connection
    .createOffer()
    .then((offer) =>
      connection.setLocalDescription(offer).then(() => ({ sdp: offer.sdp ?? '', type: 'offer' })),
    );
/*
 * A request sent before Android binds the app to the ROV tether leaves over
 * Wi-Fi and hangs until the OS gives up on it, so abort it and retry instead.
 */
const negotiateOffer = (signalingUrl: string, offer: StreamOffer): Promise<string> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => {
    controller.abort();
  }, SIGNALING_TIMEOUT_MS);
  return fetch(signalingUrl, {
    body: offer.sdp,
    headers: { 'Content-Type': 'application/sdp' },
    method: 'POST',
    signal: controller.signal,
  })
    .then((response) => {
      if (!response.ok) {
        throw new Error('Failed to connect to stream');
      }
      return response.text();
    })
    .finally(() => {
      clearTimeout(timeout);
    });
};
const isActiveConnection = (state: WebRTCState, connection: RTCPeerConnection): boolean =>
  !state.disposed && state.peerConnection === connection;
const markDisconnected = (handlers: UiHandlers): void => {
  setRecordingStore({ webrtcConnected: false });
  handlers.setHasError(true);
  handlers.setIsLoading(false);
};
const bindConnectionEvents = (connection: RTCPeerConnection, context: ConnectContext): void => {
  const { getVideo, handlers, setup, state } = context;
  connection.ontrack = (event): void => {
    if (!isActiveConnection(state, connection)) {
      return;
    }
    logInfo('WebRTC track received, kind:', event.track.kind);
    handlers.setIsLoading(true);
    setRecordingStore({ webrtcConnected: true });
    const [stream] = event.streams;
    attachVideoStream(getVideo, stream, handlers);
  };
  connection.oniceconnectionstatechange = (): void => {
    if (
      !isActiveConnection(state, connection) ||
      !ICE_RECONNECT_STATES.has(connection.iceConnectionState)
    ) {
      return;
    }
    logInfo(`WebRTC connection state is ${connection.iceConnectionState}, reconnecting...`);
    markDisconnected(handlers);
    scheduleRetry(state, setup);
  };
};
const createPeerConnection = (context: ConnectContext): RTCPeerConnection => {
  // `max-bundle`: WebKitGTK does not implement the default `balanced` policy.
  const connection = new RTCPeerConnection({ bundlePolicy: 'max-bundle' });
  context.state.peerConnection = connection;
  bindConnectionEvents(connection, context);
  const transceiver = connection.addTransceiver('video', { direction: 'recvonly' });
  preferH264(transceiver);
  capJitterBuffer(transceiver);
  return connection;
};
// WebKitGTK throws NotSupportedError when GStreamer lacks webrtcbin; retrying cannot fix that.
const tryCreatePeerConnection = (context: ConnectContext): RTCPeerConnection | undefined => {
  // A retry keeps an earlier error so the camera status does not flip every attempt;
  // Playback clears it.
  context.handlers.setIsLoading(true);
  try {
    return createPeerConnection(context);
  } catch (error: unknown) {
    closePeerConnection(context.state);
    logError('WebRTC video is not supported by this system', describeError(error));
    context.handlers.setIsUnsupported(true);
    context.handlers.setIsLoading(false);
    return;
  }
};
const connectWebRTC = (context: ConnectContext): Promise<void> => {
  const signalingUrl = getSignalingUrl();
  if (context.state.disposed || signalingUrl.length === 0) {
    return Promise.resolve();
  }
  setRecordingStore({ webrtcConnected: false });
  clearRetryTimeout(context.state);
  closePeerConnection(context.state);
  const connection = tryCreatePeerConnection(context);
  if (!connection) {
    return Promise.resolve();
  }
  return createOffer(connection)
    .then((offer) => {
      if (!isActiveConnection(context.state, connection)) {
        return;
      }
      return negotiateOffer(signalingUrl, offer).then((answerSdp) => {
        if (isActiveConnection(context.state, connection)) {
          return connection.setRemoteDescription({ sdp: answerSdp, type: 'answer' });
        }
        return;
      });
    })
    .catch((error: unknown) => {
      if (!isActiveConnection(context.state, connection)) {
        return;
      }
      logInfo('WebRTC connection failed, retrying in 3 seconds...', describeError(error));
      markDisconnected(context.handlers);
      scheduleRetry(context.state, context.setup);
    });
};

export const createWebRTCConnection = (
  getVideo: () => HTMLVideoElement | undefined,
  handlers: UiHandlers,
  beforeReplace: () => Promise<void>,
): WebRTCConnection => {
  const state: WebRTCState = { disposed: false, attempt: 0 };
  const setup = (): void => {
    state.attempt += 1;
    const { attempt } = state;
    clearRetryTimeout(state);
    beforeReplace()
      .then(() => {
        if (state.disposed || attempt !== state.attempt) {
          return;
        }
        const context: ConnectContext = { getVideo, handlers, setup, state };
        return connectWebRTC(context);
      })
      .catch(ignoreRejection);
  };
  const dispose = (): void => {
    state.disposed = true;
    clearRetryTimeout(state);
    closePeerConnection(state);
  };
  return { dispose, setup };
};
export type { WebRTCConnection };
