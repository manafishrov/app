import { hasTouchScreen } from '@/lib/platform';
import * as m from '@/paraglide/messages';

import { BINDING_SECTIONS as GAMEPAD_BINDING_SECTIONS } from '../../input/gamepadSettings/gamepadSettingsData';
import { BINDING_SECTIONS as KEYBOARD_BINDING_SECTIONS } from '../../input/keyboardBindings';
import { onPage } from '../settingEntry';

const touch = m.controls_tab_touch;
const gamepad = m.controls_tab_gamepad;
const keyboard = m.controls_tab_keyboard;

export const CONTROLS = onPage('/settings/controls', [
  {
    id: 'controls.touch.enabled',
    label: m.touch_settings_enabled,
    description: m.touch_settings_enabled_description,
    group: touch,
    tab: 'touch',
    available: hasTouchScreen,
  },
  {
    id: 'controls.touch.hideWithGamepad',
    label: m.touch_settings_hide_with_gamepad,
    description: m.touch_settings_hide_with_gamepad_description,
    group: touch,
    tab: 'touch',
    fallback: 'controls.touch.enabled',
    available: hasTouchScreen,
  },
  {
    id: 'controls.touch.swapSides',
    label: m.touch_settings_swap_sides,
    description: m.touch_settings_swap_sides_description,
    group: touch,
    tab: 'touch',
    fallback: 'controls.touch.enabled',
    available: hasTouchScreen,
  },
  {
    id: 'controls.touch.size',
    label: m.touch_settings_size,
    group: touch,
    tab: 'touch',
    fallback: 'controls.touch.enabled',
    available: hasTouchScreen,
  },
  {
    id: 'controls.gamepad.controller',
    label: m.gamepad_select_label,
    group: gamepad,
    tab: 'gamepad',
  },
  {
    id: 'controls.gamepad.setupGuide',
    label: m.gamepad_setup_guide_title,
    terms: [m.gamepad_setup_step_select, m.gamepad_setup_step_bind, m.gamepad_setup_step_verify],
    group: gamepad,
    tab: 'gamepad',
    section: true,
    fallback: 'controls.gamepad.controller',
  },
  {
    id: 'controls.gamepad.customActions',
    label: m.capability_bindings,
    description: m.capability_bindings_description,
    group: gamepad,
    tab: 'gamepad',
    section: true,
    fallback: 'controls.gamepad.controller',
  },
  {
    id: 'controls.keyboard.customActions',
    label: m.capability_bindings,
    description: m.capability_bindings_description,
    group: keyboard,
    tab: 'keyboard',
    section: true,
  },
]);

const bindingSettingId = <Tab extends 'gamepad' | 'keyboard', Key extends string>(
  tab: Tab,
  key: Key,
): `controls.${Tab}.${Key}` => `controls.${tab}.${key}`;

export const GAMEPAD_BINDINGS = GAMEPAD_BINDING_SECTIONS.flatMap((section) =>
  section.fields.map((field) => ({
    id: bindingSettingId('gamepad', field.key),
    to: '/settings/controls' as const,
    label: field.label,
    group: (): string => `${gamepad()} › ${section.title()}`,
    tab: 'gamepad' as const,
    fallback: 'controls.gamepad.controller',
  })),
);

export const KEYBOARD_BINDINGS = KEYBOARD_BINDING_SECTIONS.flatMap((section) =>
  section.fields.map((field) => ({
    id: bindingSettingId('keyboard', field.key),
    to: '/settings/controls' as const,
    label: field.label,
    group: (): string => `${keyboard()} › ${section.title()}`,
    tab: 'keyboard' as const,
  })),
);
