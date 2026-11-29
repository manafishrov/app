// @vitest-environment happy-dom
/* oxlint-disable max-statements -- Keep key/focus sequences and their assertions together. */
import { afterEach, expect, it } from 'vitest';

import { createKeyboardTracker } from './keyboard';

let cleanup = (): void => {
  document.body.replaceChildren();
};
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
});

it('releases held piloting keys when a text field receives focus and ignores typing', () => {
  const tracker = createKeyboardTracker();
  ({ cleanup } = tracker);
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  expect(tracker.pressedKeys.has('KeyW')).toBe(true);
  const input = document.createElement('input');
  document.body.append(input);
  input.focus();
  expect(tracker.pressedKeys.size).toBe(0);
  input.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
  expect(tracker.pressedKeys.size).toBe(0);
  input.blur();
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', repeat: true }));
  expect(tracker.pressedKeys.size).toBe(0);
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  expect(tracker.pressedKeys.has('KeyW')).toBe(true);
});

it('ignores command chords and contenteditable input without losing key release handling', () => {
  const tracker = createKeyboardTracker();
  ({ cleanup } = tracker);
  globalThis.dispatchEvent(
    new KeyboardEvent('keydown', { code: 'KeyH', ctrlKey: true, shiftKey: true }),
  );
  expect(tracker.pressedKeys.size).toBe(0);
  const editor = document.createElement('div');
  editor.setAttribute('contenteditable', 'true');
  const text = document.createElement('span');
  editor.append(text);
  document.body.append(editor);
  text.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
  expect(tracker.pressedKeys.size).toBe(0);
  globalThis.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
  globalThis.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW' }));
  expect(tracker.pressedKeys.size).toBe(0);
});
