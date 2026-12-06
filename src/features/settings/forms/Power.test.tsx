// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import * as m from '@/paraglide/messages';
import { defaultRovConfig, setRovConfigStore } from '@/stores/rovConfig';
import { setRovConfig } from '@/tauri';

import { Power } from './Power';

vi.mock('@/tauri', () => ({ setRovConfig: vi.fn<() => Promise<void>>().mockResolvedValue() }));
vi.mock('@/tauri/gamepad', () => ({ playConfirmHaptic: vi.fn() }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

/** Longer than the form's 500 ms autosubmit debounce. */
const PAST_DEBOUNCE_MS = 700;
const STORED_LIMIT = 30;
const MAX_LIMIT = 100;

const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

beforeEach(() => {
  vi.clearAllMocks();
  setRovConfigStore(structuredClone(defaultRovConfig));
  document.body.append(host);
  dispose = render(() => <Power />, host);
});

afterEach(() => {
  dispose();
  host.remove();
  document.body.replaceChildren();
});

const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const thrustersThumb = (): HTMLElement => {
  const thumb = host.querySelector<HTMLElement>(
    '[data-setting-id="power.thrustersLimit"] [data-part="thumb"]',
  );
  if (!thumb) {
    throw new Error('No thrusters limit slider');
  }
  return thumb;
};

/** Moves the thrusters limit to its maximum, as a keyboard user would. */
const raiseThrustersLimit = (): Promise<void> => {
  const thumb = thrustersThumb();
  thumb.focus();
  thumb.dispatchEvent(new FocusEvent('focus'));
  thumb.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
  return vi.waitFor(() => {
    expect(document.body.textContent).toContain(m.power_high_power_warning_title());
  });
};

const dialogButton = (label: string): HTMLButtonElement => {
  const button = [...document.querySelectorAll('button')].find(
    (element) => element.textContent.trim() === label,
  );
  if (!button) {
    throw new Error(`No ${label} button`);
  }
  return button;
};

const sentThrustersLimits = (): (number | undefined)[] =>
  vi.mocked(setRovConfig).mock.calls.map(([config]) => config.power && config.power.thrustersLimit);

it('does not send an unconfirmed high limit, even after the autosubmit debounce', () =>
  raiseThrustersLimit()
    .then(() => wait(PAST_DEBOUNCE_MS))
    .then(() => {
      expect(sentThrustersLimits()).not.toContain(MAX_LIMIT);
      expect(thrustersThumb().getAttribute('aria-valuenow')).toBe(String(MAX_LIMIT));
    }));

it('sends the high limit once confirmed', () =>
  raiseThrustersLimit()
    .then(() => wait(PAST_DEBOUNCE_MS))
    .then(() => {
      dialogButton(m.power_high_power_warning_confirm()).click();
      return vi.waitFor(() => {
        expect(sentThrustersLimits()).toContain(MAX_LIMIT);
      });
    }));

it('restores the last confirmed limit when cancelled', () =>
  raiseThrustersLimit()
    .then(() => wait(PAST_DEBOUNCE_MS))
    .then(() => {
      dialogButton(m.power_high_power_warning_cancel()).click();
      return vi.waitFor(() => {
        expect(thrustersThumb().getAttribute('aria-valuenow')).toBe(String(STORED_LIMIT));
      });
    })
    .then(() => wait(PAST_DEBOUNCE_MS))
    .then(() => {
      expect(sentThrustersLimits().every((limit) => limit === STORED_LIMIT)).toBe(true);
    }));
