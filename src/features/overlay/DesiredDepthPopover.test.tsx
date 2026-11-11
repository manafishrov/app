import { createSignal, Show } from 'solid-js';
// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  closeDesiredDepthPopup,
  desiredDepthPopupStore,
  openDesiredDepthPopup,
} from '@/stores/desiredDepthPopup';
import { isInputSuppressed } from '@/stores/inputState';
import { setDepthHoldOptimistic } from '@/stores/rovStatus';
import { setDesiredDepth } from '@/tauri/desiredDepth';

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
  setDepthHoldOptimistic(false);
  vi.mocked(setDesiredDepth).mockReset().mockResolvedValue();
  hold.set.mockReset();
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
const SETTLE_MS = 50;
const HOLD_ATTEMPTS = 2;
const openEditor = (): Promise<void> => {
  cleanup = render(() => <DesiredDepthPopover>Target</DesiredDepthPopover>, host);
  trigger().click();
  return vi.waitFor(() => {
    expect(document.activeElement).toBe(input());
  });
};
const primary = (): HTMLButtonElement => {
  const element = document.querySelector<HTMLButtonElement>('.depth-editor-primary');
  if (!element) {
    throw new Error('Primary action missing');
  }
  return element;
};
const alertText = (): string | null => {
  const alert = document.querySelector('.depth-adjustment [role="alert"]');
  return alert ? alert.textContent : null;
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
        primary().click();
      }
      return vi.waitFor(() => {
        expect(isInputSuppressed()).toBe(false);
        expect(document.activeElement).toBe(trigger());
      });
    });
});

it('holds at the drafted depth when depth hold is off', () =>
  openEditor().then(() => {
    expect(primary().textContent).toBe('Hold at 0.0 m');
    primary().click();
    return vi.waitFor(() => {
      // The target is sent even though it is the value the editor opened on.
      expect(setDesiredDepth).toHaveBeenCalledWith(0);
      expect(hold.set).toHaveBeenCalledWith(true);
      expect(isInputSuppressed()).toBe(false);
    });
  }));

it('rejects an empty draft instead of holding at an older target', () =>
  openEditor()
    .then(() => {
      input().value = '';
      input().dispatchEvent(new Event('input', { bubbles: true }));
      return vi.waitFor(() => {
        expect(desiredDepthPopupStore.draftDepth).toBe('');
      });
    })
    .then(() => {
      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      return vi.waitFor(() => {
        expect(alertText()).toBe('Enter a depth of 0 m or more.');
        expect(hold.set).not.toHaveBeenCalled();
      });
    }));

it('retries a failed hold from the same button', () => {
  hold.set.mockRejectedValueOnce(new Error('offline'));
  return openEditor()
    .then(() => {
      primary().click();
      return vi.waitFor(() => {
        expect(alertText()).toContain("Couldn't turn on depth hold");
      });
    })
    .then(() => {
      primary().click();
      return vi.waitFor(() => {
        expect(hold.set).toHaveBeenCalledTimes(HOLD_ATTEMPTS);
        expect(isInputSuppressed()).toBe(false);
      });
    });
});

it('never lets an older editing session engage hold or close a newer editor', () => {
  const requests: ((error: Error) => void)[] = [];
  vi.mocked(setDesiredDepth).mockImplementationOnce(
    () =>
      new Promise<void>((_resolve, reject) => {
        requests.push(reject);
      }),
  );
  return openEditor()
    .then(() => {
      primary().click();
      return closeDesiredDepthPopup();
    })
    .then(() => {
      trigger().click();
      return vi.waitFor(() => {
        expect(document.activeElement).toBe(input());
      });
    })
    .then(() => {
      const [failTarget] = requests;
      if (!failTarget) {
        throw new Error('Target request missing');
      }
      failTarget(new Error('lost'));
      return new Promise((resolve) => {
        setTimeout(resolve, SETTLE_MS);
      });
    })
    .then(() => {
      expect(hold.set).not.toHaveBeenCalled();
      expect(document.querySelectorAll('.depth-adjustment input')).toHaveLength(1);
    });
});

it('lets Enter on Release release instead of confirming', () => {
  setDepthHoldOptimistic(true);
  return openEditor().then(() => {
    const release = [
      ...document.querySelectorAll<HTMLButtonElement>('.depth-editor-footer button'),
    ].find((button) => button.textContent === 'Release');
    if (!release) {
      throw new Error('Release missing');
    }
    release.focus();
    release.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return new Promise((resolve) => {
      setTimeout(resolve, SETTLE_MS);
    }).then(() => {
      // Enter belongs to the focused button, not to Done.
      expect(document.querySelectorAll('.depth-adjustment input')).toHaveLength(1);
      release.click();
      return vi.waitFor(() => {
        expect(hold.set).toHaveBeenCalledWith(false);
      });
    });
  });
});
