import type { JSXElement } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import { Spinner } from '@manafishrov/ui/spinner';
import RecordIcon from '~icons/material-symbols/fiber-manual-record';
import StopIcon from '~icons/material-symbols/stop';

import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';
import { getDuration, recordingStore, setRecordingStore } from '@/stores/recording';
import { playConfirmHaptic } from '@/tauri/gamepad';

import { headerButtonSize } from './buttonSize';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const PAD_LENGTH = 2;
const [undef] = [] as undefined[];

const handleRecordingClick = (): void => {
  const { isRecording } = recordingStore;
  playConfirmHaptic(configStore.selectedGamepadId);
  setRecordingStore({ isRecording: !isRecording, startTime: isRecording ? undef : Date.now() });
};

const recordingLabel = (): string => {
  if (recordingStore.isFinalizing) {
    return m.cockpit_recording_saving();
  }
  return recordingStore.isRecording ? m.cockpit_stop_recording() : m.cockpit_record();
};

const recordingActionLabel = (): string => {
  if (recordingStore.isFinalizing) {
    return m.cockpit_recording_saving();
  }
  return recordingStore.isRecording
    ? m.controls_recording_stop_recording()
    : m.controls_recording_start_recording();
};

const useDuration = (): (() => string) => {
  const [elapsed, setElapsed] = createSignal(0);
  const update = (): void => {
    setElapsed(Math.floor(getDuration() / MS_PER_SECOND));
  };
  createEffect(() => {
    update();
    if (recordingStore.isRecording) {
      const timer = setInterval(update, MS_PER_SECOND);
      onCleanup(() => {
        clearInterval(timer);
      });
    }
  });
  const duration = (): string =>
    `${Math.floor(elapsed() / SECONDS_PER_MINUTE)
      .toString()
      .padStart(
        PAD_LENGTH,
        '0',
      )}:${(elapsed() % SECONDS_PER_MINUTE).toString().padStart(PAD_LENGTH, '0')}`;
  return duration;
};

export const RecordingButton = (props: {
  showDuration?: boolean;
  compact?: boolean;
}): JSXElement => {
  const duration = useDuration();
  return (
    <Button
      size={headerButtonSize}
      class='header-action recording-action'
      data-recording={recordingStore.isRecording}
      data-finalizing={recordingStore.isFinalizing}
      variant={recordingStore.isRecording ? 'destructive' : 'outline'}
      disabled={
        recordingStore.isFinalizing ||
        (!recordingStore.webrtcConnected && !recordingStore.isRecording)
      }
      onClick={handleRecordingClick}
      aria-label={recordingActionLabel()}
      title={
        recordingStore.webrtcConnected
          ? m.cockpit_recording_persists()
          : m.cockpit_recording_needs_video()
      }
    >
      <Show when={!recordingStore.isFinalizing} fallback={<Spinner />}>
        <Show
          when={recordingStore.isRecording}
          fallback={<RecordIcon class='recording-symbol' aria-hidden='true' />}
        >
          <StopIcon class='recording-symbol' aria-hidden='true' />
        </Show>
      </Show>
      <Show
        when={
          !(props.compact === true && recordingStore.isRecording && props.showDuration !== false)
        }
      >
        <span>
          {props.compact === true && recordingStore.isFinalizing
            ? m.cockpit_recording_saving_short()
            : recordingLabel()}
        </span>
      </Show>
      <Show when={recordingStore.isRecording && props.showDuration !== false}>
        <span class='recording-duration font-sans tabular-nums'>{duration()}</span>
      </Show>
    </Button>
  );
};
