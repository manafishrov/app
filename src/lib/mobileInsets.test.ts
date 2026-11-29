import { invoke } from '@tauri-apps/api/core';
// @vitest-environment happy-dom
/* oxlint-disable no-magic-numbers -- Native physical pixels and CSS pixel fixtures. */
import { afterEach, expect, it, vi } from 'vitest';

import { cssWindowInsets, trackNativeInsets, type NativeWindowInsets } from './mobileInsets';

const channels = vi.hoisted(() => [] as { onmessage: (insets: NativeWindowInsets) => void }[]);
vi.mock('@tauri-apps/api/core', () => ({
  Channel: class {
    // oxlint-disable-next-line class-methods-use-this -- Match the Tauri Channel callback property.
    onmessage: (insets: NativeWindowInsets) => void = (): void => {
      // Replaced by the subscriber.
    };
    constructor() {
      channels.push(this);
    }
  },
  invoke: vi.fn<() => Promise<void>>().mockResolvedValue(),
}));
vi.mock('./log', () => ({ logError: vi.fn() }));
const landscape: NativeWindowInsets = {
  left: 90,
  top: 0,
  right: 0,
  bottom: 0,
  imeBottom: 0,
  width: 2400,
};
afterEach(() => {
  channels.length = 0;
  vi.unstubAllGlobals();
});

it('converts physical pixels using the actual WebView width rather than assuming density', () => {
  expect(cssWindowInsets(landscape, 800)['--safe-left']).toBe('30px');
  expect(cssWindowInsets({ ...landscape, width: 1200 }, 400)['--safe-left']).toBe('30px');
  expect(cssWindowInsets({ ...landscape, width: 0 }, 800)['--safe-left']).toBe('0px');
});

// oxlint-disable-next-line max-statements -- Follow one subscriber through IME, rotation, cleanup and reload.
it('handles first delivery, IME close, rotation/resume and reload without retaining page state', () => {
  vi.stubGlobal('innerWidth', 800);
  const root = document.documentElement;
  const cleanup = trackNativeInsets();
  const [channel] = channels;
  if (!channel) {
    throw new Error('Missing insets channel');
  }
  expect(invoke).toHaveBeenCalledWith('plugin:manafish-mobile|start_window_insets', { channel });
  channel.onmessage(landscape);
  expect(root.style.getPropertyValue('--safe-left')).toBe('30px');
  channel.onmessage({ ...landscape, imeBottom: 600 });
  expect(root.style.getPropertyValue('--keyboard-height')).toBe('200px');
  expect(root.matches('[data-native-keyboard]')).toBe(true);
  channel.onmessage(landscape);
  expect(root.style.getPropertyValue('--keyboard-height')).toBe('0px');
  expect(root.matches('[data-native-keyboard]')).toBe(false);
  vi.stubGlobal('innerWidth', 360);
  channel.onmessage({ ...landscape, width: 1080, left: 0, top: 90 });
  expect(root.style.getPropertyValue('--safe-left')).toBe('0px');
  expect(root.style.getPropertyValue('--safe-top')).toBe('30px');
  cleanup();
  channel.onmessage(landscape);
  expect(root.style.getPropertyValue('--safe-left')).toBe('');
  const reloaded = trackNativeInsets();
  const [, next] = channels;
  if (!next) {
    throw new Error('Missing reloaded channel');
  }
  next.onmessage({ ...landscape, width: 1080, left: 0, top: 90 });
  expect(root.style.getPropertyValue('--safe-top')).toBe('30px');
  reloaded();
});
