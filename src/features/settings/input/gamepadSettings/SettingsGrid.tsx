import type { Component } from 'solid-js';

import { H3 } from '@manafishrov/ui/typography';

import type { GamepadBindings, GamepadInput } from '@/stores/config';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';

import { GamepadBindInput } from '../gamepadBindInput';
import { BINDING_SECTIONS } from './gamepadSettingsData';

const SettingsGrid: Component<{
  selectedGamepadId: string | null;
  bindings: GamepadBindings;
  onBindChange: (bindingKey: keyof GamepadBindings, next: GamepadInput | null) => void;
}> = (props) => (
  <div class='grid grid-cols-1 gap-6 sm:auto-rows-min sm:grid-cols-2'>
    <For each={BINDING_SECTIONS}>
      {(section) => (
        <div class={`space-y-2 ${section.class ?? ''}`.trim()}>
          <H3>{section.title()}</H3>
          <For each={section.fields}>
            {(field) => (
              <SettingAnchor id={`controls.gamepad.${field.key}` as const}>
                <GamepadBindInput
                  label={field.label()}
                  value={props.bindings[field.key]}
                  selectedGamepadId={props.selectedGamepadId}
                  onChange={(next): void => {
                    props.onBindChange(field.key, next);
                  }}
                />
              </SettingAnchor>
            )}
          </For>
        </div>
      )}
    </For>
  </div>
);

export { SettingsGrid };
