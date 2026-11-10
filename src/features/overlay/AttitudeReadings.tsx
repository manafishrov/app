import type { Component } from 'solid-js';

import * as m from '@/paraglide/messages';

/** Numeric attitude stays readable independently of the diagram's viewBox. */
export const AttitudeReadings: Component<{
  pitch: number;
  roll: number;
  deltaYaw: number;
  autoStabilization: boolean;
}> = (props) => (
  <div class='attitude-readings'>
    <div>
      <span>{m.overlay_pitch_short()}</span>
      <strong>{props.pitch.toFixed(1)}°</strong>
    </div>
    <div>
      <span>{m.overlay_roll_short()}</span>
      <strong>{props.roll.toFixed(1)}°</strong>
    </div>
    <Show when={props.autoStabilization}>
      <div>
        <span>ΔYaw</span>
        <strong>{props.deltaYaw.toFixed(1)}°</strong>
      </div>
    </Show>
  </div>
);
