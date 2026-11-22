// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { isTextEntryTarget } from '@/input/keyboard';
import { setConnectionStatusStore } from '@/stores/connectionStatus';
import { createDefaultOverlayLayout } from '@/stores/overlayDefaults';
import { switchOverlayLayout } from '@/stores/overlayLayoutSelection';
import { rovConfigStore, setRovConfigStore, type RovConfig } from '@/stores/rovConfig';
import { getRovOverlay } from '@/stores/rovOverlay';

import { LayoutPicker } from './LayoutPicker';

const mocks = vi.hoisted(() => ({
  setRovConfig: vi.fn<(patch: Partial<RovConfig>) => Promise<void>>(),
}));
vi.mock('@/tauri/rovConfig', () => ({ setRovConfig: mocks.setRovConfig }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

/** Stands in for the ROV: it stores what it is sent and confirms it. */
const confirmSave = (patch: Partial<RovConfig>): Promise<void> => {
  setRovConfigStore({ ...rovConfigStore, ...patch });
  return Promise.resolve();
};

const LONG_NAME = 'Night survey with the forward camera tilted and every reading shown';
const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

const radio = (value: string): HTMLInputElement => {
  const input = host.querySelector<HTMLInputElement>(`input[value="${value}"]`);
  if (!input) {
    throw new Error(`No ${value} choice`);
  }
  return input;
};

beforeEach(() => {
  localStorage.clear();
  switchOverlayLayout('default');
  document.body.append(host);
  setConnectionStatusStore({ isConnected: true, delay: 24 });
  mocks.setRovConfig.mockImplementation(confirmSave);
  setRovConfigStore({
    ...rovConfigStore,
    overlay: {
      activeLayoutId: 'default',
      layouts: [
        createDefaultOverlayLayout('Default'),
        { ...createDefaultOverlayLayout(LONG_NAME), id: 'survey' },
      ],
    },
  });
});

afterEach(() => {
  dispose();
  host.remove();
  mocks.setRovConfig.mockReset();
});

it('offers stored layouts by name and Viewing until it is saved', () => {
  dispose = render(() => <LayoutPicker />, host);

  expect(
    [...host.querySelectorAll('[data-part="item-text"]')].map((text) => text.textContent),
  ).toEqual(['Default', LONG_NAME, 'Viewing']);
  expect(radio('default').checked).toBe(true);
  expect(host.querySelector(`[title="${LONG_NAME}"]`)).not.toBeNull();
  // Keyboard focus lands on the radio input, which piloting input ignores.
  expect(isTextEntryTarget(radio('viewing'))).toBe(true);
});

it('switches layout and lets the cockpit reveal hidden instruments', () => {
  const onSelect = vi.fn();
  dispose = render(() => <LayoutPicker onSelect={onSelect} />, host);

  radio('viewing').click();

  return vi
    .waitFor(() => {
      expect(getRovOverlay().activeLayoutId).toBe('viewing');
    })
    .then(() => {
      expect(onSelect).toHaveBeenCalledOnce();
      expect(getRovOverlay().layouts.map((layout) => layout.id)).toEqual([
        'default',
        'survey',
        'viewing',
      ]);
      expect(radio('viewing').checked).toBe(true);
    });
});

it("still switches layout while the ROV is offline, since the choice is this device's", () => {
  setConnectionStatusStore({ isConnected: false, delay: null });
  dispose = render(() => <LayoutPicker />, host);

  radio('viewing').click();

  return vi.waitFor(() => {
    expect(getRovOverlay().activeLayoutId).toBe('viewing');
    expect(mocks.setRovConfig).not.toHaveBeenCalled();
  });
});
