import type { Component } from 'solid-js';

import type { GamepadBindings } from '@/stores/config';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import * as m from '@/paraglide/messages';

export const BindingGuide: Component<{
  bindings: GamepadBindings | null;
  gamepad: Gamepad | undefined;
}> = (props) => {
  const count = (): number =>
    Object.values(props.bindings ?? {}).filter((binding) => binding !== null).length;
  return (
    <SettingAnchor id='controls.gamepad.setupGuide'>
      <section class='binding-guide' aria-label={m.gamepad_setup_guide_title()}>
        <h2>{m.gamepad_setup_guide_title()}</h2>
        <ol>
          <li>{m.gamepad_setup_step_select()}</li>
          <li>{m.gamepad_setup_step_bind()}</li>
          <li>{m.gamepad_setup_step_verify()}</li>
        </ol>
        <Show when={props.gamepad}>
          {(gamepad) => (
            <p class='binding-guide-status'>
              {m.gamepad_setup_device_summary({
                axes: gamepad().axes.length,
                buttons: gamepad().buttons.length,
                bound: count(),
              })}
            </p>
          )}
        </Show>
      </section>
    </SettingAnchor>
  );
};
