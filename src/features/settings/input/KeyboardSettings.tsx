import type { Component } from 'solid-js';

import { H3 } from '@manafishrov/ui/typography';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import { logError } from '@/lib/log';
import { type KeyboardBindings, type KeyboardInput, configStore, setConfig } from '@/stores/config';
import { playConfirmHaptic } from '@/tauri/gamepad';

import { BINDING_SECTIONS } from './keyboardBindings';
import { KeyboardBindInput } from './keyboardBindInput';

const updateKeyboardBinding = (
  bindingKey: keyof KeyboardBindings,
  value: KeyboardInput | null,
): void => {
  const updatedBindings: KeyboardBindings = {
    ...configStore.keyboard,
    [bindingKey]: value,
  };

  setConfig({ keyboard: updatedBindings })
    .then(() => {
      playConfirmHaptic(configStore.selectedGamepadId);
    })
    .catch(logError);
};

const KeyboardSettings: Component = () => (
  <div class='grid grid-cols-1 gap-6 sm:auto-rows-min sm:grid-cols-2'>
    <For each={BINDING_SECTIONS}>
      {(section) => (
        <div class={`space-y-2 ${section.class ?? ''}`.trim()}>
          <H3>{section.title()}</H3>
          <For each={section.fields}>
            {(field) => (
              <SettingAnchor id={`controls.keyboard.${field.key}` as const}>
                <KeyboardBindInput
                  label={field.label()}
                  value={configStore.keyboard[field.key]}
                  onChange={(next) => {
                    updateKeyboardBinding(field.key, next);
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

export { KeyboardSettings };
