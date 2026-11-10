// @vitest-environment happy-dom
/* oxlint-disable max-statements -- Navigation assertions share one recording session. */
import { createSignal, Show, type JSXElement } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import { recordingStore, setRecordingStore } from '@/stores/recording';

import type { RecordingEnd } from './recording';

import { VideoStream } from './index';
import { VideoSessionProvider } from './Session';

const mocks = vi.hoisted(() => ({
  setup: vi.fn(),
  beforeReplace: (): Promise<void> => Promise.resolve(),
  ended: (reason: 'ended' | 'error' | 'startFailed'): void => {
    throw new Error(`Session callback missing: ${reason}`);
  },
  dispose: vi.fn(),
  start: vi.fn(),
  stop: vi.fn<() => Promise<void>>().mockResolvedValue(),
}));
vi.mock('@/lib/platform', () => ({ isMobile: false }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));
vi.mock('./stream', () => ({
  createWebRTCConnection: (
    _video: () => HTMLVideoElement,
    _handlers: object,
    beforeReplace: () => Promise<void>,
  ): { setup: () => void; dispose: () => void } => {
    mocks.beforeReplace = beforeReplace;
    return { setup: mocks.setup, dispose: mocks.dispose };
  },
}));
vi.mock('./recording', () => ({
  createRecording: (
    _video: () => HTMLVideoElement,
    ended: (reason: RecordingEnd) => void,
  ): { start: () => void; stop: () => Promise<void> } => {
    mocks.ended = ended;
    return { start: mocks.start, stop: mocks.stop };
  },
}));
vi.mock('@manafishrov/ui/link', () => ({
  Link: (props: { children: JSXElement }): JSXElement => <a>{props.children}</a>,
}));
const host = document.createElement('div');
let cleanup = (): void => {
  host.replaceChildren();
};
afterEach(() => {
  cleanup();
  setRecordingStore({ isRecording: false, isFinalizing: false });
  mocks.stop.mockReset().mockResolvedValue();
  host.replaceChildren();
  vi.clearAllMocks();
});

it('keeps one camera and recorder alive through cockpit/settings/preview navigation', () => {
  const [view, setView] = createSignal('cockpit');
  cleanup = render(
    () => (
      <VideoSessionProvider>
        <Show when={view() === 'cockpit'}>
          <div data-view='cockpit'>
            <VideoStream />
          </div>
        </Show>
        <Show when={view() === 'layout'}>
          <div data-view='layout'>
            <VideoStream preview />
          </div>
        </Show>
      </VideoSessionProvider>
    ),
    host,
  );
  const video = host.querySelector('video');
  expect(video).not.toBeNull();
  expect(mocks.setup).toHaveBeenCalledOnce();
  setRecordingStore('isRecording', true);
  expect(mocks.start).toHaveBeenCalledOnce();
  setView('settings');
  expect(recordingStore.isRecording).toBe(true);
  expect(host.querySelector('[hidden] video')).toBe(video);
  expect(mocks.stop).not.toHaveBeenCalled();
  expect(mocks.dispose).not.toHaveBeenCalled();
  setView('layout');
  expect(host.querySelector('[data-view="layout"] video')).toBe(video);
  expect(mocks.setup).toHaveBeenCalledOnce();
  setView('cockpit');
  expect(host.querySelector('[data-view="cockpit"] video')).toBe(video);
  setRecordingStore('isRecording', false);
  expect(mocks.stop).toHaveBeenCalledOnce();
});

it('clears recording UI and waits for saving before source replacement', () => {
  let finishSaving: () => void = vi.fn();
  const saving = new Promise<void>((resolve) => {
    finishSaving = resolve;
  });
  mocks.stop.mockReturnValue(saving);
  cleanup = render(
    () => (
      <VideoSessionProvider>
        <VideoStream />
      </VideoSessionProvider>
    ),
    host,
  );
  setRecordingStore('isRecording', true);
  const replacement = mocks.beforeReplace();
  expect(recordingStore.isRecording).toBe(false);
  expect(recordingStore.isFinalizing).toBe(true);
  finishSaving();
  return replacement.then(() => {
    expect(recordingStore.isFinalizing).toBe(false);
    expect(mocks.start).toHaveBeenCalledOnce();
  });
});
it('reconciles actual recorder failure with the timer and recording UI', () => {
  cleanup = render(
    () => (
      <VideoSessionProvider>
        <VideoStream />
      </VideoSessionProvider>
    ),
    host,
  );
  setRecordingStore({ isRecording: true, startTime: Date.now() });
  mocks.ended('error');
  expect(recordingStore.isRecording).toBe(false);
  expect(recordingStore.startTime).toBeUndefined();
  expect(mocks.stop).toHaveBeenCalledOnce();
});
