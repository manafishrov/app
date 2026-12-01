// @vitest-environment happy-dom
import { expect, it } from 'vitest';

import { swallowUntilReleased } from './holdKeys';

const press = (type: 'keydown' | 'keyup', code: string): boolean => {
  const event = new KeyboardEvent(type, { code, cancelable: true });
  globalThis.dispatchEvent(event);
  return event.defaultPrevented;
};

it('swallows a bound key until its release, then lets it through again', () => {
  swallowUntilReleased(['Space']);
  expect(press('keydown', 'Space')).toBe(true);
  expect(press('keydown', 'KeyW')).toBe(false);
  expect(press('keyup', 'Space')).toBe(true);
  expect(press('keydown', 'Space')).toBe(false);
  expect(press('keyup', 'Space')).toBe(false);
});

it('stops swallowing when the window loses focus before the release', () => {
  swallowUntilReleased(['Space']);
  globalThis.dispatchEvent(new Event('blur'));
  expect(press('keydown', 'Space')).toBe(false);
});
