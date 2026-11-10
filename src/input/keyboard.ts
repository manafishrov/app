import type { CleanupFn } from '@/input/types';
import type { KeyboardInput } from '@/stores/config';

import { normalizeBindValue } from '@/input/bindings';

export const isTextEntryTarget = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  Boolean(
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], .cm-editor',
    ),
  );

type KeyboardHandlers = {
  handleKeyDown: (event: KeyboardEvent) => void;
  handleKeyUp: (event: KeyboardEvent) => void;
  handleVisibilityChange: (event: Event) => void;
  handleFocusIn: (event: FocusEvent) => void;
};

const createKeyboardHandlers = (pressedKeys: Set<string>): KeyboardHandlers => {
  const handleKeyDown = (event: KeyboardEvent): void => {
    if (
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      isTextEntryTarget(event.target)
    ) {
      pressedKeys.clear();
      return;
    }
    if (!event.repeat || pressedKeys.has(event.code)) {
      pressedKeys.add(event.code);
    }
  };

  const handleKeyUp = (event: KeyboardEvent): void => {
    pressedKeys.delete(event.code);
  };

  const handleVisibilityChange = (event: Event): void => {
    if (document.hidden || event.type === 'blur') {
      pressedKeys.clear();
    }
  };

  const handleFocusIn = (event: FocusEvent): void => {
    if (isTextEntryTarget(event.target)) {
      pressedKeys.clear();
    }
  };

  return { handleKeyDown, handleKeyUp, handleVisibilityChange, handleFocusIn };
};

export const createKeyboardTracker = (): {
  pressedKeys: Set<string>;
  cleanup: CleanupFn;
} => {
  const pressedKeys = new Set<string>();

  const { handleKeyDown, handleKeyUp, handleVisibilityChange, handleFocusIn } =
    createKeyboardHandlers(pressedKeys);
  document.addEventListener('focusin', handleFocusIn);
  globalThis.addEventListener('blur', handleVisibilityChange);
  globalThis.addEventListener('keydown', handleKeyDown);
  globalThis.addEventListener('keyup', handleKeyUp);
  document.addEventListener('visibilitychange', handleVisibilityChange);

  const cleanup = (): void => {
    document.removeEventListener('focusin', handleFocusIn);
    globalThis.removeEventListener('blur', handleVisibilityChange);
    globalThis.removeEventListener('keydown', handleKeyDown);
    globalThis.removeEventListener('keyup', handleKeyUp);
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    pressedKeys.clear();
  };

  return { pressedKeys, cleanup };
};

export const getKeyboardValue = (input: KeyboardInput | null, pressedKeys: Set<string>): number => {
  if (!input) {
    return 0;
  }

  const rawValue = pressedKeys.has(input.key) ? 1 : 0;
  return normalizeBindValue(rawValue, input.minValue, input.maxValue);
};
