import type { Component } from 'solid-js';

import { TouchAxis, getActiveGamepad, releaseTouchAxes, type TouchAxes } from '@/input';
import { hasTouchScreen } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';

import { Joystick } from './Joystick';
import { SpringSlider } from './SpringSlider';

type ClusterProps = {
  setAxis: (axis: number, value: number) => void;
};

/*
 * Whether the gamepad chosen in settings is connected. An unconfigured
 * controller does not count, since it would not drive the ROV.
 */
const createGamepadActive = (): (() => boolean) => {
  const [connections, setConnections] = createSignal(0);
  const update = (): void => {
    setConnections((count) => count + 1);
  };
  globalThis.addEventListener('gamepadconnected', update);
  globalThis.addEventListener('gamepaddisconnected', update);
  onCleanup(() => {
    globalThis.removeEventListener('gamepadconnected', update);
    globalThis.removeEventListener('gamepaddisconnected', update);
  });
  return createMemo(() => {
    connections();
    return getActiveGamepad(configStore.selectedGamepadId) !== null;
  });
};

// Screen up is negative, so vertical deflection is flipped for forward and up.
const MoveCluster: Component<ClusterProps> = (props) => (
  <div class='touch-cluster touch-cluster--move'>
    <div class='touch-item'>
      <span class='touch-axis-label'>{m.touch_controls_heave()}</span>
      <SpringSlider
        orientation='vertical'
        label={m.touch_controls_heave()}
        class='touch-heave'
        onChange={(value) => {
          props.setAxis(TouchAxis.heave, -value);
        }}
      />
    </div>
    <div class='touch-item'>
      <span class='touch-axis-label touch-stick-label'>{m.touch_controls_move_short()}</span>
      <Joystick
        label={m.touch_controls_move()}
        class='touch-stick'
        onChange={(deflection) => {
          props.setAxis(TouchAxis.sway, deflection.horizontal);
          props.setAxis(TouchAxis.surge, -deflection.vertical);
        }}
      />
    </div>
  </div>
);

const TurnCluster: Component<ClusterProps> = (props) => (
  <div class='touch-cluster touch-cluster--turn'>
    <div class='touch-item'>
      <span class='touch-axis-label'>{m.touch_controls_roll()}</span>
      <SpringSlider
        orientation='horizontal'
        label={m.touch_controls_roll()}
        class='touch-roll'
        onChange={(value) => {
          props.setAxis(TouchAxis.roll, value);
        }}
      />
    </div>
    <div class='touch-item'>
      <span class='touch-axis-label touch-stick-label'>{m.touch_controls_turn_short()}</span>
      <Joystick
        label={m.touch_controls_turn()}
        class='touch-stick'
        onChange={(deflection) => {
          props.setAxis(TouchAxis.yaw, deflection.horizontal);
          props.setAxis(TouchAxis.pitch, -deflection.vertical);
        }}
      />
    </div>
  </div>
);

/*
 * Whether the on-screen controls are on screen: the device has a touch screen,
 * they are switched on in settings and, unless the pilot keeps them, the
 * selected gamepad has not taken over.
 */
export const createTouchControlsShown = (): (() => boolean) => {
  const gamepadActive = createGamepadActive();
  return createMemo(
    () =>
      hasTouchScreen &&
      configStore.touchControls.enabled &&
      !(configStore.touchControls.hideWithGamepad && gamepadActive()),
  );
};

/*
 * On-screen sticks laid out like the keyboard controls: the left stick moves
 * (surge and sway) with heave above it, and the right stick turns (yaw and
 * pitch) with roll above it. Swapping sides mirrors the pair.
 */
export const TouchControls: Component<{ axes: TouchAxes }> = (props) => {
  onCleanup(() => {
    releaseTouchAxes(props.axes);
  });

  const setAxis = (axis: number, value: number): void => {
    props.axes[axis] = value;
  };

  return (
    <div class='touch-controls' data-swapped={configStore.touchControls.swapSides}>
      <MoveCluster setAxis={setAxis} />
      <TurnCluster setAxis={setAxis} />
    </div>
  );
};
