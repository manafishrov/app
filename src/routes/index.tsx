import { cn } from '@manafishrov/ui';
import { createFileRoute } from '@tanstack/solid-router';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { createSignal, onCleanup, onMount, type JSXElement } from 'solid-js';

import { useSceneGeometry } from '@/features/cockpit/useSceneGeometry';
import { DetectionOverlay } from '@/features/detection/DetectionOverlay';
import { setFeedbackCamera } from '@/features/feedback/scene';
import { MobileToolbar } from '@/features/header/MobileToolbar';
import { Overlay } from '@/features/overlay';
import { RecordingIndicator } from '@/features/overlay/RecordingIndicator';
import { TouchControls, createTouchControlsShown } from '@/features/touchControls';
import { CameraFeedback, VideoStream } from '@/features/videoStream';
import { CameraFrame } from '@/features/videoStream/CameraFrame';
import {
  createDirectionVectorLoop,
  createKeyboardTracker,
  createStateToggleLoop,
  createTouchAxes,
  type TouchAxes,
} from '@/input';
import { isMobile } from '@/lib/platform';
import { configStore, recordingStore } from '@/stores';
import { instrumentsShown, recordingShownInScene } from '@/stores/cockpitView';
import { closeDesiredDepthPopup } from '@/stores/desiredDepthPopup';
import { deactivateDirectionVector, sendDirectionVector } from '@/tauri';

const FULLSCREEN_POLL_INTERVAL = 500;

const INVALID_INTERVAL = -1;
const DIRECTION_TRANSPORT = {
  deactivate: deactivateDirectionVector,
  send: sendDirectionVector,
};

const noop = function noop(): void {
  // Noop
};

const useControlInputs = (touchAxes: TouchAxes): void => {
  let keyboardCleanup: () => void = noop;
  let directionCleanup: () => void = noop;
  let stateCleanup: () => void = noop;

  onMount(() => {
    const { pressedKeys, cleanup } = createKeyboardTracker();
    keyboardCleanup = cleanup;

    directionCleanup = createDirectionVectorLoop(
      configStore,
      { pressedKeys, touchAxes },
      DIRECTION_TRANSPORT,
    );

    stateCleanup = createStateToggleLoop(
      configStore,
      pressedKeys,
      () => recordingStore.isRecording,
      () => recordingStore.webrtcConnected,
    );
  });

  onCleanup(() => {
    keyboardCleanup();
    directionCleanup();
    stateCleanup();
  });
};

const useFullscreenTracking = (setIsFullscreen: (val: boolean) => unknown): void => {
  // Mobile apps are always full screen and have no window to watch.
  if (isMobile) {
    return;
  }

  let unlistenResize: () => void = noop;
  let fullscreenPollInterval = INVALID_INTERVAL;

  const syncFullscreenState = (): void => {
    getCurrentWindow().isFullscreen().then(setIsFullscreen).catch(noop);
  };

  onMount(() => {
    const win = getCurrentWindow();
    syncFullscreenState();

    win
      .onResized(() => {
        syncFullscreenState();
      })
      .then((resizeCleanup) => {
        unlistenResize = resizeCleanup;
      })
      .catch(noop);

    fullscreenPollInterval = globalThis.setInterval(syncFullscreenState, FULLSCREEN_POLL_INTERVAL);
  });

  onCleanup(() => {
    unlistenResize();

    if (fullscreenPollInterval !== INVALID_INTERVAL) {
      globalThis.clearInterval(fullscreenPollInterval);
    }
  });
};

const clearCockpit = (): void => {
  setFeedbackCamera(null);
  closeDesiredDepthPopup().catch(noop);
};

const HomePage = (): JSXElement => {
  const [isFullscreen, setIsFullscreen] = createSignal(false);
  const touchAxes = createTouchAxes();
  const [cockpit, setCockpit] = createSignal<HTMLElement>();
  const touchControlsShown = createTouchControlsShown();
  useSceneGeometry(cockpit);

  useControlInputs(touchAxes);
  useFullscreenTracking(setIsFullscreen);

  onCleanup(clearCockpit);

  return (
    <main
      ref={setCockpit}
      class={cn(
        'cockpit',
        isMobile && 'cockpit--touch',
        isMobile && touchControlsShown() && 'cockpit--sticks',
        !isMobile && !isFullscreen() && 'cockpit--windowed',
      )}
      data-touch-size={configStore.touchControls.size}
    >
      <div class='cockpit-scene'>
        <CameraFrame class='cockpit-camera' ref={setFeedbackCamera}>
          <VideoStream />
          <DetectionOverlay />
          <Show when={instrumentsShown()}>
            <Overlay />
          </Show>
          {/* Full screen hides the title bar, so the camera must always show a running recording. */}
          <Show when={isFullscreen() && recordingStore.isRecording && !recordingShownInScene()}>
            <div class='cockpit-recording instrument-material'>
              <RecordingIndicator />
            </div>
          </Show>
        </CameraFrame>
        <CameraFeedback />
      </div>
      {/* On desktop these actions live in the title bar. */}
      <Show when={isMobile}>
        <MobileToolbar />
        <Show when={touchControlsShown()}>
          <TouchControls axes={touchAxes} />
        </Show>
      </Show>
    </main>
  );
};

export const Route = createFileRoute('/')({
  component: HomePage,
});
