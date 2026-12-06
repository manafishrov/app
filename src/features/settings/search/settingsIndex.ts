import type { SettingEntry } from './settingEntry';

import { APP_CONNECTION, APPEARANCE, DETECTION, GENERAL, SD_CARD } from './entries/application';
import { CAMERA, VIEW } from './entries/camera';
import { CONTROLS, GAMEPAD_BINDINGS, KEYBOARD_BINDINGS } from './entries/controls';
import { REGULATOR } from './entries/regulator';
import {
  CALIBRATION,
  CUSTOM_ACTIONS,
  FIRMWARE,
  MCU,
  MODEL,
  POWER,
  ROV_CONNECTION,
  SYSTEM,
} from './entries/vehicle';

export type { SettingEntry } from './settingEntry';

/** Every searchable setting, in sidebar order and then in the order each page shows them. */
export const SETTINGS_INDEX = [
  ...GENERAL,
  ...APPEARANCE,
  ...CONTROLS,
  ...GAMEPAD_BINDINGS,
  ...KEYBOARD_BINDINGS,
  ...APP_CONNECTION,
  ...DETECTION,
  ...SYSTEM,
  ...FIRMWARE,
  ...MCU,
  ...CALIBRATION,
  ...REGULATOR,
  ...CAMERA,
  ...VIEW,
  ...MODEL,
  ...POWER,
  ...ROV_CONNECTION,
  ...CUSTOM_ACTIONS,
  ...SD_CARD,
] satisfies readonly SettingEntry[];

export type SettingId = (typeof SETTINGS_INDEX)[number]['id'];

/** The index as plain entries, for code that reads optional fields. */
export const SETTING_ENTRIES: readonly SettingEntry[] = SETTINGS_INDEX;
