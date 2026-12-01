// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, expect, it, vi } from 'vitest';

import { type TouchControlsConfig, defaultConfig, setConfigStore } from '@/stores/config';

import { createTouchControlsShown } from './index';

vi.mock('@/lib/log', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }));

const gamepad = vi.hoisted(() => ({ active: false }));
const device = vi.hoisted(() => ({ touchScreen: true }));

vi.mock('@/lib/platform', () => ({
  isMobile: false,
  get hasTouchScreen(): boolean {
    return device.touchScreen;
  },
}));

// Only the stick maths and the controller lookup; the rest of input is not needed.
vi.mock('@/input', () =>
  import('@/input/touch').then((touch) => ({
    ...touch,
    getActiveGamepad: (): object | null => (gamepad.active ? {} : null),
  })),
);

const shownWith = (touchControls: Partial<TouchControlsConfig>): boolean => {
  setConfigStore({
    ...defaultConfig,
    touchControls: { ...defaultConfig.touchControls, enabled: true, ...touchControls },
  });
  return createRoot((dispose) => {
    const shown = createTouchControlsShown()();
    dispose();
    return shown;
  });
};

afterEach(() => {
  gamepad.active = false;
  device.touchScreen = true;
  setConfigStore(defaultConfig);
});

it('shows the sticks until the selected controller takes over', () => {
  expect(shownWith({})).toBe(true);
  gamepad.active = true;
  expect(shownWith({})).toBe(false);
});

it('keeps the sticks beside a controller when the pilot asks for them', () => {
  gamepad.active = true;
  expect(shownWith({ hideWithGamepad: false })).toBe(true);
});

it('hides the sticks when they are switched off', () => {
  expect(shownWith({ enabled: false })).toBe(false);
  expect(shownWith({ enabled: false, hideWithGamepad: false })).toBe(false);
});

it('never shows the sticks without a touch screen', () => {
  device.touchScreen = false;
  expect(shownWith({})).toBe(false);
});
