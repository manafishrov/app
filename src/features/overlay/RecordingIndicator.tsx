import type { Component } from 'solid-js';

import * as m from '@/paraglide/messages';
import { getDuration, recordingStore } from '@/stores/recording';

import { useIsOverlayPreview } from './OverlayPreview';

const SECONDS_PER_MINUTE = 60;
const TIME_PAD_LENGTH = 2;
const MS_PER_SECOND = 1000;

const [undef] = [] as undefined[];

const formatTime = (seconds: number): string => {
  const mins = Math.floor(seconds / SECONDS_PER_MINUTE);
  const secs = seconds % SECONDS_PER_MINUTE;
  return `${mins.toString().padStart(TIME_PAD_LENGTH, '0')}:${secs.toString().padStart(TIME_PAD_LENGTH, '0')}`;
};

const RecordingIndicator: Component = () => {
  const [elapsed, setElapsed] = createSignal(0);
  const isPreview = useIsOverlayPreview();

  createEffect(() => {
    if (!recordingStore.isRecording || recordingStore.startTime === undef) {
      setElapsed(0);
      return;
    }

    const updateElapsed = (): void => {
      setElapsed(Math.floor(getDuration() / MS_PER_SECOND));
    };
    updateElapsed();
    const interval = setInterval(updateElapsed, MS_PER_SECOND);

    onCleanup(() => {
      clearInterval(interval);
    });
  });

  return (
    <div
      aria-label={m.overlay_widget_recording()}
      class={
        isPreview() || recordingStore.isRecording ? 'overlay-surface overlay-reading' : 'hidden'
      }
    >
      <span class='flex items-center gap-2'>
        <span class='overlay-lamp' data-lit='' data-tone='critical' aria-hidden='true' />
        <span class='overlay-value'>{formatTime(elapsed())}</span>
      </span>
    </div>
  );
};

export { RecordingIndicator };
