// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, expect, it, vi } from 'vitest';

import { type TouchControlsConfig, defaultConfig, setConfigStore } from '@/stores/config';

import { createTouchControlsShown } from './index';

vi.mock('@/lib/log', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }));

const gamepad = vi.hoisted(() => ({ active: false }));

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
    touchControls: { ...defaultConfig.touchControls, ...touchControls },
  });
  return createRoot((dispose) => {
    const shown = createTouchControlsShown()();
    dispose();
    return shown;
  });
};

afterEach(() => {
  gamepad.active = false;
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
