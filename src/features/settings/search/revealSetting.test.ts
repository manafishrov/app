// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { requestSettingReveal, useSettingReveal } from './revealSetting';

vi.mock('@/lib/platform', () => ({ isMobile: false, isAndroid: false, hasTouchScreen: false }));

const root = document.createElement('div');
let dispose = (): void => {
  root.replaceChildren();
};
const scrollIntoView = vi.fn();
const HIGHLIGHT_MS = 2000;
const ANCHOR_TIMEOUT_MS = 5000;

beforeEach(() => {
  document.body.append(root);
  Element.prototype.scrollIntoView = scrollIntoView;
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    useSettingReveal(() => root);
  });
});

afterEach(() => {
  dispose();
  root.replaceChildren();
  root.remove();
  scrollIntoView.mockClear();
  vi.useRealTimers();
});

const anchor = (id: string, inner = '<input type="number" />'): HTMLElement => {
  const element = document.createElement('div');
  element.dataset['settingId'] = id;
  element.innerHTML = `<label>Setting</label>${inner}`;
  root.append(element);
  return element;
};

const nextFrame = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

it('waits for a setting that renders after its data loads, then scrolls, highlights and focuses it', () => {
  requestSettingReveal({ id: 'power.minBatteryVoltage' });
  return nextFrame()
    .then(() => {
      expect(scrollIntoView).not.toHaveBeenCalled();
      const setting = anchor('power.minBatteryVoltage');
      return vi
        .waitFor(() => {
          expect(scrollIntoView).toHaveBeenCalledOnce();
        })
        .then(() => setting);
    })
    .then((setting) => {
      expect(setting.dataset['searchHighlight']).toBe('');
      expect(document.activeElement).toBe(setting.querySelector('input'));
    });
});

it('focuses a section itself rather than its first control', () => {
  const section = anchor('calibration.pinSetup', '<button>Test</button>');
  requestSettingReveal({ id: 'calibration.pinSetup', section: true });
  return vi.waitFor(() => {
    expect(document.activeElement).toBe(section);
  });
});

it('skips hidden and disabled controls', () => {
  const setting = anchor(
    'camera.awb',
    '<select aria-hidden="true" tabindex="-1"></select><button disabled>x</button><button>Auto</button>',
  );
  requestSettingReveal({ id: 'camera.awb' });
  return vi.waitFor(() => {
    expect(document.activeElement).toBe(setting.querySelectorAll('button')[1]);
  });
});

it('reveals the fallback, without taking over its control, while the setting stays hidden', () => {
  const fallback = anchor('camera.automaticBitrate');
  requestSettingReveal({ id: 'camera.bitrateMbps', fallback: 'camera.automaticBitrate' });
  return vi.waitFor(() => {
    expect(fallback.dataset['searchHighlight']).toBe('');
    expect(document.activeElement).toBe(fallback);
  });
});

it('prefers the setting when it shows up during the fallback grace period', () => {
  anchor('camera.automaticBitrate');
  requestSettingReveal({ id: 'camera.bitrateMbps', fallback: 'camera.automaticBitrate' });
  const setting = anchor('camera.bitrateMbps');
  return vi.waitFor(() => {
    expect(setting.dataset['searchHighlight']).toBe('');
  });
});

it('removes the highlight after a moment', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
  const setting = anchor('power.maxBatteryVoltage');
  requestSettingReveal({ id: 'power.maxBatteryVoltage' });
  vi.advanceTimersToNextFrame();
  expect(setting.dataset['searchHighlight']).toBe('');
  vi.advanceTimersByTime(HIGHLIGHT_MS);
  expect(setting.dataset['searchHighlight']).toBeUndefined();
});

it('forgets a setting that never showed, so a later visit does not jump to it', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
  requestSettingReveal({ id: 'customActions.installed', section: true });
  vi.advanceTimersByTime(ANCHOR_TIMEOUT_MS);
  dispose();
  anchor('customActions.installed');
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    useSettingReveal(() => root);
  });
  vi.advanceTimersToNextFrame();
  expect(scrollIntoView).not.toHaveBeenCalled();
});

it('forgets the request when settings close before the setting shows', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
  requestSettingReveal({ id: 'customActions.installed', section: true });
  dispose();
  anchor('customActions.installed');
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    useSettingReveal(() => root);
  });
  vi.advanceTimersToNextFrame();
  expect(scrollIntoView).not.toHaveBeenCalled();
});
