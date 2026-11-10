// @vitest-environment happy-dom
import type { JSXElement } from 'solid-js';

import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import { configStore, setConfigStore } from '@/stores/config';
import { isInputSuppressed } from '@/stores/inputState';

import { KeyboardReference } from './KeyboardReference';

vi.mock('@tanstack/solid-router', () => ({
  Link: (props: { children: JSXElement }): JSXElement => <a>{props.children}</a>,
}));
vi.mock('@/lib/log', () => ({ logWarn: vi.fn(), logError: vi.fn() }));
const host = document.createElement('div');
let cleanup = (): void => {
  host.replaceChildren();
};
afterEach(() => {
  cleanup();
  host.remove();
});

it('shows configured bindings and restores piloting and trigger focus when closed', () => {
  document.body.append(host);
  cleanup = render(() => <KeyboardReference />, host);
  const trigger = host.querySelector('button');
  if (!trigger) {
    throw new Error('Keyboard reference trigger missing');
  }
  trigger.click();
  return vi
    .waitFor(() => {
      expect(isInputSuppressed()).toBe(true);
      expect(document.querySelector('.keyboard-reference')).not.toBeNull();
    })
    .then(() => {
      setConfigStore({
        ...configStore,
        keyboard: {
          ...configStore.keyboard,
          surgeForward: { key: 'F12', minValue: 0, maxValue: 1 },
        },
      });
      const panel = document.querySelector('.keyboard-reference');
      expect(panel && panel.textContent).toContain('F 12');
      const done = [
        ...document.querySelectorAll<HTMLButtonElement>('.keyboard-reference button'),
      ].find((button) => button.textContent === 'Done');
      if (!done) {
        throw new Error('Keyboard reference dismissal missing');
      }
      done.click();
      return vi.waitFor(() => {
        expect(isInputSuppressed()).toBe(false);
        expect(document.activeElement).toBe(trigger);
      });
    });
});
