// @vitest-environment happy-dom
/* oxlint-disable no-magic-numbers -- Viewport fixtures in CSS pixels. */
import { afterEach, expect, it, vi } from 'vitest';

import { trackVisualViewport } from './visualViewport';

afterEach(() => {
  vi.unstubAllGlobals();
  document.documentElement.style.removeProperty('--visual-viewport-height');
});

const value = (): string =>
  document.documentElement.style.getPropertyValue('--visual-viewport-height');

// oxlint-disable-next-line max-statements -- Follow the viewport lifecycle, including cleanup.
it('tracks keyboard open/close and rotation, including a new document lifecycle', () => {
  const viewport = Object.assign(new EventTarget(), { height: 390 });
  vi.stubGlobal('visualViewport', viewport);
  const cleanup = trackVisualViewport();
  expect(value()).toBe('390px');
  viewport.height = 190;
  viewport.dispatchEvent(new Event('resize'));
  expect(value()).toBe('190px');
  viewport.height = 390;
  viewport.dispatchEvent(new Event('resize'));
  expect(value()).toBe('390px');
  viewport.height = 844;
  viewport.dispatchEvent(new Event('resize'));
  expect(value()).toBe('844px');
  cleanup();
  viewport.height = 320;
  viewport.dispatchEvent(new Event('resize'));
  expect(value()).toBe('');
  const remount = trackVisualViewport();
  expect(value()).toBe('320px');
  remount();
});

it('leaves the CSS fallback in browsers without visualViewport', () => {
  vi.stubGlobal('visualViewport', null);
  trackVisualViewport()();
  expect(document.documentElement.style.getPropertyValue('--visual-viewport-height')).toBe('');
});
