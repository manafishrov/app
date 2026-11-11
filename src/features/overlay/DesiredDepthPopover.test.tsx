import { createSignal, Show } from 'solid-js';
// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { closeDesiredDepthPopup, openDesiredDepthPopup } from '@/stores/desiredDepthPopup';
import { isInputSuppressed } from '@/stores/inputState';

import { DesiredDepthPopover } from './DesiredDepthPopover';

vi.mock('@/lib/log', () => ({ logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/tauri/gamepad', () => ({ playConfirmHaptic: vi.fn() }));
vi.mock('@/tauri/desiredDepth', () => ({
  setDesiredDepth: vi.fn<() => Promise<void>>().mockResolvedValue(),
}));
const hold = vi.hoisted(() => ({ set: vi.fn<(enabled: boolean) => Promise<void>>() }));
vi.mock('@/tauri/stabilization', () => ({ setDepthHold: hold.set }));
const host = document.createElement('div');
let cleanup = (): void => {
  host.replaceChildren();
};
beforeEach(() => {
  hold.set.mockResolvedValue();
  document.body.append(host);
});
afterEach(() => {
  cleanup();
  closeDesiredDepthPopup().catch(vi.fn());
  host.replaceChildren();
  host.remove();
});

it('opens one depth editor for keyboard entry when a layout contains multiple target widgets', () => {
  cleanup = render(
    () => (
      <>
        <DesiredDepthPopover>First target widget</DesiredDepthPopover>
        <DesiredDepthPopover>Second target widget</DesiredDepthPopover>
      </>
    ),
    host,
  );
  openDesiredDepthPopup();
  expect(document.querySelectorAll('.depth-adjustment input')).toHaveLength(1);
  expect(isInputSuppressed()).toBe(true);
  const buttons = host.querySelectorAll('button[aria-expanded]');
  return vi.waitFor(() => {
    expect(Array.from(buttons, (button) => button.getAttribute('aria-expanded'))).toEqual([
      'true',
      'false',
    ]);
  });
});

it('releases input suppression when the active widget unmounts and transfers keyboard entry', () => {
  const [visible, setVisible] = createSignal(true);
  cleanup = render(
    () => (
      <>
        <Show when={visible()}>
          <DesiredDepthPopover>First target widget</DesiredDepthPopover>
        </Show>
        <DesiredDepthPopover>Second target widget</DesiredDepthPopover>
      </>
    ),
    host,
  );
  openDesiredDepthPopup();
  expect(isInputSuppressed()).toBe(true);
  setVisible(false);
  expect(isInputSuppressed()).toBe(false);
  expect(document.querySelectorAll('.depth-adjustment input')).toHaveLength(0);
  openDesiredDepthPopup();
  expect(document.querySelectorAll('.depth-adjustment input')).toHaveLength(1);
  expect(isInputSuppressed()).toBe(true);
});

const input = (): HTMLInputElement => {
  const element = document.querySelector<HTMLInputElement>('.depth-adjustment input');
  if (!element) {
    throw new Error('Depth input missing');
  }
  return element;
};
const trigger = (): HTMLButtonElement => {
  const element = host.querySelector<HTMLButtonElement>('button[aria-expanded]');
  if (!element) {
    throw new Error('Target trigger missing');
  }
  return element;
};
it('dismisses Escape from Done and restores trigger focus', () => {
  cleanup = render(() => <DesiredDepthPopover>Target</DesiredDepthPopover>, host);
  trigger().click();
  return vi
    .waitFor(() => {
      expect(document.activeElement).toBe(input());
    })
    .then(() => {
      const done = document.querySelector<HTMLButtonElement>('.depth-editor-footer button');
      if (!done) {
        throw new Error('Done button missing');
      }
      done.focus();
      done.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return vi.waitFor(() => {
        expect(isInputSuppressed()).toBe(false);
        expect(document.activeElement).toBe(trigger());
      });
    });
});
it('dismisses focus-out and releases piloting-input suppression', () => {
  cleanup = render(
    () => (
      <>
        <DesiredDepthPopover>Target</DesiredDepthPopover>
        <button data-outside>Outside</button>
      </>
    ),
    host,
  );
  trigger().click();
  return vi
    .waitFor(() => {
      expect(document.activeElement).toBe(input());
    })
    .then(() => {
      const outside = host.querySelector<HTMLButtonElement>('[data-outside]');
      if (!outside) {
        throw new Error('Outside control missing');
      }
      outside.focus();
      return vi.waitFor(() => {
        expect(isInputSuppressed()).toBe(false);
      });
    });
});

it.each(['Enter', 'the primary button'])('returns focus to the target after %s', (action) => {
  cleanup = render(() => <DesiredDepthPopover>Target</DesiredDepthPopover>, host);
  trigger().click();
  return vi
    .waitFor(() => {
      expect(document.activeElement).toBe(input());
    })
    .then(() => {
      if (action === 'Enter') {
        input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      } else {
        const primary = document.querySelector<HTMLButtonElement>('.depth-editor-primary');
        if (!primary) {
          throw new Error('Primary action missing');
        }
        primary.click();
      }
      return vi.waitFor(() => {
        expect(isInputSuppressed()).toBe(false);
        expect(document.activeElement).toBe(trigger());
      });
    });
});

it('holds at the drafted depth when depth hold is off', () => {
  cleanup = render(() => <DesiredDepthPopover>Target</DesiredDepthPopover>, host);
  trigger().click();
  return vi
    .waitFor(() => {
      expect(document.activeElement).toBe(input());
    })
    .then(() => {
      const primary = document.querySelector<HTMLButtonElement>('.depth-editor-primary');
      if (!primary) {
        throw new Error('Primary action missing');
      }
      expect(primary.textContent).toBe('Hold at 0.0 m');
      primary.click();
      return vi.waitFor(() => {
        expect(hold.set).toHaveBeenCalledWith(true);
        expect(isInputSuppressed()).toBe(false);
      });
    });
});
