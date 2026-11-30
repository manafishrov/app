import { logError } from '@/lib/log';
import {
  appendRecordingChunk,
  createRecordingPath,
  ensureVideoDirectory,
  handleChunkWriteOutcome,
  saveRecording,
} from '@/tauri/recording';

const RECORDING_CHUNK_MS = 1000;
const noop: () => void = () => 0;
export type RecordingEnd = 'ended' | 'error' | 'startFailed';
export type Recording = { start: () => void; stop: () => Promise<void> };
type Capture = {
  recorder: MediaRecorder;
  writes: Promise<void>;
  finished: Promise<void>;
  expectedStop: boolean;
  consecutiveChunkFailures: number;
};
type RecordingState = {
  generation: number;
  active: Capture | null;
  starting: Promise<void> | null;
  finishing: Promise<void> | null;
};
const RECORDING_MIME_TYPES = [
  'video/mp4;codecs=avc1',
  'video/x-matroska;codecs=avc1',
  'video/webm;codecs=h264',
  'video/webm;codecs=vp8',
  'video/webm',
];
const createMediaRecorder = (stream: MediaStream): MediaRecorder => {
  const mimeType = RECORDING_MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  return typeof mimeType === 'string'
    ? new MediaRecorder(stream, { mimeType })
    : new MediaRecorder(stream);
};

const queueChunk = (capture: Capture, filePath: string, event: BlobEvent): void => {
  if (event.data.size === 0) {
    return;
  }
  // Each capture owns its path and ordered writes, including the final stop chunk.
  capture.writes = capture.writes
    .then(() => event.data.arrayBuffer())
    .then((buffer) => appendRecordingChunk(filePath, new Uint8Array(buffer)))
    .then(
      () => {
        handleChunkWriteOutcome(capture, false);
      },
      () => {
        handleChunkWriteOutcome(capture, true);
      },
    );
};

const finishCapture = (
  context: { state: RecordingState; capture: Capture; filePath: string },
  finish: () => void,
): void => {
  context.capture.writes
    .then(() => saveRecording(context.filePath))
    .catch(logError)
    .finally(() => {
      context.state.finishing = null;
      finish();
    });
};

const bindCapture = (
  context: { state: RecordingState; onEnded: (reason: RecordingEnd) => void },
  recorder: MediaRecorder,
  filePath: string,
): Capture => {
  const { state, onEnded } = context;
  let finish = noop;
  const capture: Capture = {
    recorder,
    writes: Promise.resolve(),
    expectedStop: false,
    consecutiveChunkFailures: 0,
    finished: new Promise<void>((resolve) => {
      finish = resolve;
    }),
  };
  recorder.addEventListener('dataavailable', (event): void => {
    queueChunk(capture, filePath, event);
  });
  recorder.addEventListener(
    'stop',
    (): void => {
      if (state.active !== capture) {
        return;
      }
      state.active = null;
      state.finishing = capture.finished;
      if (!capture.expectedStop) {
        onEnded('ended');
      }
      finishCapture({ state, capture, filePath }, finish);
    },
    { once: true },
  );
  recorder.addEventListener(
    'error',
    (): void => {
      capture.expectedStop = true;
      onEnded('error');
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    },
    { once: true },
  );
  return capture;
};

const startRecording = (
  state: RecordingState,
  getVideo: () => HTMLVideoElement | undefined,
  onEnded: (reason: RecordingEnd) => void,
): void => {
  if (state.active || state.starting || state.finishing) {
    return;
  }
  const video = getVideo();
  const stream = video && video.srcObject;
  if (
    !(stream instanceof MediaStream) ||
    !stream.getVideoTracks().some((track) => track.enabled && track.readyState !== 'ended')
  ) {
    onEnded('startFailed');
    return;
  }
  state.generation += 1;
  const { generation } = state;
  state.starting = ensureVideoDirectory()
    .then(() => {
      if (generation !== state.generation) {
        return;
      }
      const recorder = createMediaRecorder(stream);
      return createRecordingPath(recorder.mimeType).then((path) => {
        if (generation !== state.generation) {
          return;
        }
        state.active = bindCapture({ state, onEnded }, recorder, path);
        recorder.start(RECORDING_CHUNK_MS);
      });
    })
    .catch((error: unknown) => {
      logError('Failed to start recording', error);
      if (generation === state.generation) {
        state.active = null;
        onEnded('startFailed');
      }
    })
    .finally(() => {
      state.starting = null;
    });
};

const stopRecording = (state: RecordingState): Promise<void> => {
  state.generation += 1;
  const { active } = state;
  if (active) {
    if (!active.expectedStop && active.recorder.state !== 'inactive') {
      active.expectedStop = true;
      active.recorder.stop();
    }
    return active.finished;
  }
  return state.finishing ?? state.starting ?? Promise.resolve();
};

export const createRecording = (
  getVideo: () => HTMLVideoElement | undefined,
  onEnded: (reason: RecordingEnd) => void,
): Recording => {
  const state: RecordingState = { generation: 0, active: null, starting: null, finishing: null };
  return {
    start: (): void => {
      startRecording(state, getVideo, onEnded);
    },
    stop: () => stopRecording(state),
  };
};
