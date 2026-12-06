// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setConnectionStatusStore } from '@/stores/connectionStatus';

import { controlsTab, setControlsTab } from '../input/controlsTab';
import { SettingsSearch } from './SettingsSearch';

vi.mock('@/lib/platform', () => ({ isMobile: false, isAndroid: false, hasTouchScreen: false }));
vi.mock('@/lib/log', () => ({ logError: vi.fn(), logWarn: vi.fn(), logInfo: vi.fn() }));
const reveal = vi.hoisted(() => vi.fn());
vi.mock('./revealSetting', () => ({ requestSettingReveal: reveal }));

const navigate = vi.fn();
const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

beforeEach(() => {
  document.body.append(host);
  const [query, setQuery] = createSignal('');
  dispose = render(
    () => <SettingsSearch query={query} setQuery={setQuery} navigate={navigate} />,
    host,
  );
});

afterEach(() => {
  dispose();
  host.remove();
  vi.clearAllMocks();
  setConnectionStatusStore({ isConnected: false, delay: null });
  setControlsTab('gamepad');
});

const find = (selector: string): HTMLElement => {
  const element = host.querySelector<HTMLElement>(selector);
  if (!element) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return element;
};
const input = (): HTMLInputElement =>
  host.querySelector('input') ?? document.createElement('input');
const type = (value: string): void => {
  input().value = value;
  input().dispatchEvent(new InputEvent('input', { bubbles: true }));
};
const press = (...keys: string[]): void => {
  for (const key of keys) {
    input().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  }
};
/** The label and place of the option the combobox points at, or '' when none is active. */
const active = (): string => {
  const id = input().getAttribute('aria-activedescendant') ?? '';
  const option = host.querySelector(`[id="${id}"][aria-selected="true"]`);
  return option === null ? '' : (option.textContent ?? '');
};

it('is a combobox over a listbox of matching settings', () => {
  setConnectionStatusStore({ isConnected: true, delay: null });
  expect(input().getAttribute('aria-expanded')).toBe('false');
  type('brightness');
  expect(input().getAttribute('role')).toBe('combobox');
  expect(input().getAttribute('aria-expanded')).toBe('true');
  expect(input().getAttribute('aria-controls')).toBe(find('[role="listbox"]').id);
  expect(active()).toBe('BrightnessCamera › Image');
});

it('moves with the arrow keys and wraps around', () => {
  setConnectionStatusStore({ isConnected: true, delay: null });
  type('surge forward');
  expect(active()).toBe('Surge forwardControls › Controller › Surge');
  press('ArrowDown');
  expect(active()).toBe('Surge forwardControls › Keyboard › Surge');
  press('ArrowUp', 'ArrowUp');
  expect(active()).toContain('Regulator › Direction Coefficients');
});

it('opens the active result with Enter on its tab and asks the page to reveal it', () => {
  setConnectionStatusStore({ isConnected: true, delay: null });
  type('surge forward');
  press('ArrowDown', 'Enter');
  expect(controlsTab()).toBe('keyboard');
  expect(reveal).toHaveBeenCalledWith(
    expect.objectContaining({ id: 'controls.keyboard.surgeForward' }),
  );
  expect(navigate).toHaveBeenCalledWith('/settings/controls');
  expect(input().value).toBe('');
  expect(host.querySelector('[role="listbox"]')).toBeNull();
});

it('opens a section result without revealing a setting', () => {
  type('joystick');
  press('Enter');
  expect(navigate).toHaveBeenCalledWith('/settings/controls');
  expect(reveal).not.toHaveBeenCalled();
});

it('skips vehicle settings while the ROV is offline', () => {
  type('dshot speed');
  expect(host.textContent).toContain('Connect to the ROV to edit vehicle settings.');
  expect(active()).toBe('');
  press('Enter');
  find('[role="option"]').click();
  expect(navigate).not.toHaveBeenCalled();
});

it('clears with Escape and says when nothing matches', () => {
  type('qwxz');
  expect(find('[role="status"]').textContent).toContain('No settings match');
  press('Escape');
  expect(input().value).toBe('');
  expect(host.querySelector('[role="status"]')).toBeNull();
});

it('opens a result on click', () => {
  setConnectionStatusStore({ isConnected: true, delay: null });
  type('dshot');
  find('[role="option"]').click();
  expect(reveal).toHaveBeenCalledWith(expect.objectContaining({ id: 'mcu.dshotSpeed' }));
  expect(navigate).toHaveBeenCalledWith('/settings/rov/mcu');
});
