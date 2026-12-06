import { afterEach, expect, it, vi } from 'vitest';

import { setConnectionStatusStore } from '@/stores/connectionStatus';

import { searchSettings } from './searchResults';

vi.mock('@/lib/platform', () => ({ isMobile: false, isAndroid: false, hasTouchScreen: false }));
vi.mock('@/lib/log', () => ({ logError: vi.fn(), logWarn: vi.fn(), logInfo: vi.fn() }));

type Summary = {
  label: string;
  context: string;
  to: string;
  disabled: boolean;
  snippet: string | null;
  id: string | null;
  tab: string | null;
};

/** The results as plain values, with the setting reduced to its id and Controls tab. */
const search = (query: string): Summary[] =>
  searchSettings(query).map((result) => ({
    label: result.label,
    context: result.context,
    to: result.to,
    disabled: result.disabled,
    snippet: result.snippet,
    id: result.setting ? result.setting.id : null,
    tab: result.setting && result.setting.tab ? result.setting.tab : null,
  }));
const labels = (query: string): string[] => search(query).map((result) => result.label);

afterEach(() => {
  setConnectionStatusStore({ isConnected: false, delay: null });
});

it('finds a single setting by its label and says where it lives', () => {
  setConnectionStatusStore({ isConnected: true, delay: null });
  expect(search('brightness')[0]).toEqual({
    label: 'Brightness',
    context: 'Camera › Image',
    to: '/settings/rov/camera',
    disabled: false,
    snippet: null,
    id: 'camera.brightness',
    tab: null,
  });
});

it('finds settings by words in their description and shows that description', () => {
  const resolution = search('bandwidth').find((result) => result.label === 'Resolution');
  expect(resolution ? resolution.snippet : null).toContain('bandwidth');
});

it('keeps finding sections by title and the Controls search terms', () => {
  expect(labels('camera')[0]).toBe('Camera');
  expect(labels('joystick')).toContain('Controls');
});

it('lists a page before its settings when both match the same way', () => {
  expect(labels('power').slice(0, ['page', 'setting'].length)).toEqual([
    'Power',
    'User Maximum Power (Thrusters)',
  ]);
});

it('matches every word across the setting and its page', () => {
  expect(labels('regulator depth rate')).toEqual(['Depth Rate']);
  expect(search('keyboard record')).toEqual([
    expect.objectContaining({ label: 'Record', context: 'Controls › Keyboard › Other' }),
  ]);
});

it('finds the same binding on the controller and keyboard tabs, before description matches', () => {
  expect(search('surge forward').map((result) => [result.label, result.tab])).toEqual([
    ['Surge forward', 'gamepad'],
    ['Surge forward', 'keyboard'],
    // The regulator's surge coefficient: "Thrusters to activate to move forward".
    ['Surge', null],
  ]);
});

it('marks vehicle settings unavailable until the ROV connects', () => {
  expect(search('dshot speed')[0]).toMatchObject({ disabled: true });
  setConnectionStatusStore({ isConnected: true, delay: null });
  expect(search('dshot speed')[0]).toMatchObject({ disabled: false });
});

it('leaves out settings this device does not have', () => {
  expect(labels('show touch controls')).toEqual([]);
});

it('finds nothing for gibberish', () => {
  expect(search('qwxz')).toEqual([]);
});
