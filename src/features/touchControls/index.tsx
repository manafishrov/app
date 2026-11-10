import type { Component } from 'solid-js';

import { TouchAxis, getActiveGamepad, releaseTouchAxes, type TouchAxes } from '@/input';
import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';

import { Joystick } from './Joystick';
import { SpringSlider } from './SpringSlider';

type ClusterProps = {
  setAxis: (axis: number, value: number) => void;
};

/*
 * Whether the gamepad chosen in settings is connected. It takes over from the
 * on-screen controls; an unconfigured controller does not, since it would not
 * drive the ROV.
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
    <div class='touch-item touch-aux touch-aux--heave' data-touch-side='left'>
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
    <div class='touch-item touch-main' data-touch-side='left'>
      <span class='touch-axis-label touch-stick-label'>
        <span class='touch-label-long'>{m.touch_controls_move()}</span>
        <span class='touch-label-short'>{m.touch_controls_move_short()}</span>
      </span>
      <Joystick
        label={m.touch_controls_move()}
        class='touch-stick touch-stick--move'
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
    <div class='touch-item touch-aux touch-aux--roll' data-touch-side='right'>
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
    <div class='touch-item touch-main' data-touch-side='right'>
      <span class='touch-axis-label touch-stick-label'>
        <span class='touch-label-long'>{m.touch_controls_turn()}</span>
        <span class='touch-label-short'>{m.touch_controls_turn_short()}</span>
      </span>
      <Joystick
        label={m.touch_controls_turn()}
        class='touch-stick touch-stick--turn'
        onChange={(deflection) => {
          props.setAxis(TouchAxis.yaw, deflection.horizontal);
          props.setAxis(TouchAxis.pitch, -deflection.vertical);
        }}
      />
    </div>
  </div>
);

/*
 * On-screen sticks laid out like the keyboard controls: the left stick moves
 * (surge and sway) with heave alongside it, and the right stick turns (yaw and
 * pitch) with roll alongside it on compact screens. They hide while the selected gamepad is connected.
 */
export const TouchControls: Component<{ axes: TouchAxes }> = (props) => {
  const gamepadActive = createGamepadActive();

  createEffect(() => {
    if (gamepadActive()) {
      releaseTouchAxes(props.axes);
    }
  });
  onCleanup(() => {
    releaseTouchAxes(props.axes);
  });

  const setAxis = (axis: number, value: number): void => {
    props.axes[axis] = value;
  };

  return (
    <Show when={!gamepadActive()}>
      <div class='touch-controls'>
        <MoveCluster setAxis={setAxis} />
        <TurnCluster setAxis={setAxis} />
      </div>
    </Show>
  );
};
