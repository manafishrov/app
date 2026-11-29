// @vitest-environment happy-dom
/* oxlint-disable max-classes-per-file -- Stream and recorder fake separate browser APIs. */
/* oxlint-disable max-statements -- Lifecycle tests keep events and finalization assertions together. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { createRecording } from './recording';

const mocks = vi.hoisted(() => ({
  directory: vi.fn<() => Promise<void>>(),
  path: vi.fn<(type: string) => Promise<string>>(),
  append: vi.fn<(path: string, bytes: Uint8Array) => Promise<void>>(),
  save: vi.fn<(path: string) => Promise<void>>(),
}));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));
vi.mock('@/tauri/recording', () => ({
  ensureVideoDirectory: mocks.directory,
  createRecordingPath: mocks.path,
  appendRecordingChunk: mocks.append,
  saveRecording: mocks.save,
  handleChunkWriteOutcome: vi.fn(),
}));
class TestStream {
  tracks = [{ enabled: true, readyState: 'live' }];
  getVideoTracks(): { enabled: boolean; readyState: string }[] {
    return this.tracks;
  }
}
class TestRecorder extends EventTarget {
  static instances: TestRecorder[] = [];
  static isTypeSupported = (): boolean => true;
  state: RecordingState = 'inactive';
  mimeType = 'video/webm';
  constructor() {
    super();
    TestRecorder.instances.push(this);
  }
  start(): void {
    this.state = 'recording';
  }
  chunk(text: string): void {
    const event = new Event('dataavailable');
    Object.defineProperty(event, 'data', { value: new Blob([text]) });
    this.dispatchEvent(event);
  }
  stop(): void {
    this.state = 'inactive';
    this.chunk('final');
    this.dispatchEvent(new Event('stop'));
  }
}
const video = (): HTMLVideoElement => {
  const element = document.createElement('video');
  Object.defineProperty(element, 'srcObject', { value: new TestStream() });
  return element;
};
const active = (): TestRecorder => {
  const [recorder] = TestRecorder.instances;
  if (!recorder) {
    throw new Error('Recorder did not start');
  }
  return recorder;
};
beforeEach(() => {
  vi.stubGlobal('MediaStream', TestStream);
  vi.stubGlobal('MediaRecorder', TestRecorder);
  TestRecorder.instances = [];
  mocks.directory.mockReset().mockResolvedValue();
  mocks.path.mockReset().mockResolvedValue('/recording.webm');
  mocks.append.mockReset().mockResolvedValue();
  mocks.save.mockReset().mockResolvedValue();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('waits for the final chunk and save before completing stop', () => {
  let finishSave: () => void = vi.fn();
  mocks.save.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        finishSave = resolve;
      }),
  );
  const ended = vi.fn();
  const recording = createRecording(video, ended);
  recording.start();
  return vi
    .waitFor(() => {
      expect(active().state).toBe('recording');
    })
    .then(() => {
      active().chunk('first');
      let finished = false;
      const stopping = recording.stop().then(() => {
        finished = true;
      });
      return vi
        .waitFor(() => {
          expect(mocks.save).toHaveBeenCalledOnce();
        })
        .then(() => {
          expect(finished).toBe(false);
          expect(
            mocks.append.mock.calls.map(([, bytes]) => new TextDecoder().decode(bytes)),
          ).toEqual(['first', 'final']);
          expect(ended).not.toHaveBeenCalled();
          finishSave();
          return stopping;
        });
    });
});

it('reconciles unexpected recorder termination and preserves its final video', () => {
  const ended = vi.fn();
  const recording = createRecording(video, ended);
  recording.start();
  return vi
    .waitFor(() => {
      expect(active().state).toBe('recording');
    })
    .then(() => {
      active().stop();
      expect(ended).toHaveBeenCalledWith('ended');
      return recording.stop();
    })
    .then(() => {
      expect(mocks.save).toHaveBeenCalledOnce();
    });
});

it('reports recorder errors and finalizes exactly once', () => {
  const ended = vi.fn();
  const recording = createRecording(video, ended);
  recording.start();
  return vi
    .waitFor(() => {
      expect(active().state).toBe('recording');
    })
    .then(() => {
      active().dispatchEvent(new Event('error'));
      expect(ended).toHaveBeenCalledExactlyOnceWith('error');
      return recording.stop();
    })
    .then(() => {
      expect(mocks.save).toHaveBeenCalledOnce();
    });
});

it('cancels pending startup before creating a recorder', () => {
  let ready: () => void = vi.fn();
  mocks.directory.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        ready = resolve;
      }),
  );
  const recording = createRecording(video, vi.fn());
  recording.start();
  const stopped = recording.stop();
  ready();
  return stopped.then(() => {
    expect(TestRecorder.instances).toHaveLength(0);
    expect(mocks.save).not.toHaveBeenCalled();
  });
});

it('reports initialization failure so the UI can stop its timer', () => {
  mocks.directory.mockRejectedValue(new Error('disk unavailable'));
  const ended = vi.fn();
  createRecording(video, ended).start();
  return vi.waitFor(() => {
    expect(ended).toHaveBeenCalledExactlyOnceWith('startFailed');
  });
});
