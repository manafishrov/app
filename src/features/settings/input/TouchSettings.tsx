import type { Component } from 'solid-js';

import { Field, FieldContent, FieldDescription } from '@manafishrov/ui/field';
import {
  RadioGroup,
  RadioGroupItem,
  RadioGroupItemControl,
  RadioGroupItemText,
  RadioGroupLabel,
} from '@manafishrov/ui/radio-group';
import { Switch, SwitchControl, SwitchLabel, SwitchThumb } from '@manafishrov/ui/switch';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import {
  TouchControlsSize,
  configStore,
  setConfig,
  type TouchControlsConfig,
} from '@/stores/config';

const SIZES = [
  { value: TouchControlsSize.small, label: (): string => m.touch_settings_size_small() },
  { value: TouchControlsSize.medium, label: (): string => m.touch_settings_size_medium() },
  { value: TouchControlsSize.large, label: (): string => m.touch_settings_size_large() },
] as const;

const isSize = (value: string | null): value is TouchControlsSize =>
  SIZES.some((size) => size.value === value);

const updateTouchControls = (patch: Partial<TouchControlsConfig>): void => {
  setConfig({ touchControls: { ...configStore.touchControls, ...patch } }).catch(logError);
};

const SettingSwitch: Component<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = (props) => (
  <Field>
    <FieldContent>
      <Switch
        checked={props.checked}
        onCheckedChange={(details) => {
          props.onChange(details.checked);
        }}
      >
        <SwitchControl>
          <SwitchThumb />
        </SwitchControl>
        <SwitchLabel>{props.label}</SwitchLabel>
      </Switch>
      <FieldDescription>{props.description}</FieldDescription>
    </FieldContent>
  </Field>
);

/* A small landscape screen showing where the sticks sit at the chosen size. */
const TouchPreview: Component = () => (
  <div
    class='touch-preview'
    role='img'
    aria-label={m.touch_settings_preview()}
    data-size={configStore.touchControls.size}
    data-swapped={configStore.touchControls.swapSides}
    data-enabled={configStore.touchControls.enabled}
  >
    <div class='touch-preview-camera' />
    <div class='touch-preview-cluster touch-preview-cluster--move'>
      <span class='touch-preview-heave' />
      <span class='touch-preview-stick'>{m.touch_controls_move_short()}</span>
    </div>
    <div class='touch-preview-cluster touch-preview-cluster--turn'>
      <span class='touch-preview-roll' />
      <span class='touch-preview-stick'>{m.touch_controls_turn_short()}</span>
    </div>
  </div>
);

const SizePicker: Component = () => (
  <RadioGroup
    value={configStore.touchControls.size}
    orientation='horizontal'
    onValueChange={(details) => {
      if (isSize(details.value)) {
        updateTouchControls({ size: details.value });
      }
    }}
  >
    <RadioGroupLabel>{m.touch_settings_size()}</RadioGroupLabel>
    <div class='flex flex-wrap gap-x-6 gap-y-2'>
      <For each={SIZES}>
        {(size) => (
          <RadioGroupItem value={size.value} class='min-h-(--hit) cursor-pointer'>
            <RadioGroupItemControl />
            <RadioGroupItemText>{size.label()}</RadioGroupItemText>
          </RadioGroupItem>
        )}
      </For>
    </div>
  </RadioGroup>
);

export const TouchSettings: Component = () => (
  <div class='touch-settings'>
    <TouchPreview />
    <div class='flex flex-col gap-6'>
      <SettingAnchor id='controls.touch.enabled'>
        <SettingSwitch
          label={m.touch_settings_enabled()}
          description={m.touch_settings_enabled_description()}
          checked={configStore.touchControls.enabled}
          onChange={(enabled) => {
            updateTouchControls({ enabled });
          }}
        />
      </SettingAnchor>
      {/* The rest only shapes the sticks, so it goes away with them. */}
      <Show when={configStore.touchControls.enabled}>
        <SettingAnchor id='controls.touch.hideWithGamepad'>
          <SettingSwitch
            label={m.touch_settings_hide_with_gamepad()}
            description={m.touch_settings_hide_with_gamepad_description()}
            checked={configStore.touchControls.hideWithGamepad}
            onChange={(hideWithGamepad) => {
              updateTouchControls({ hideWithGamepad });
            }}
          />
        </SettingAnchor>
        <SettingAnchor id='controls.touch.swapSides'>
          <SettingSwitch
            label={m.touch_settings_swap_sides()}
            description={m.touch_settings_swap_sides_description()}
            checked={configStore.touchControls.swapSides}
            onChange={(swapSides) => {
              updateTouchControls({ swapSides });
            }}
          />
        </SettingAnchor>
        <SettingAnchor id='controls.touch.size'>
          <SizePicker />
        </SettingAnchor>
      </Show>
    </div>
  </div>
);
