// @vitest-environment happy-dom
import { invoke } from '@tauri-apps/api/core';
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { isTextEntryTarget } from '@/input/keyboard';
import { configStore, setConfigStore } from '@/stores/config';
import { createDefaultOverlayLayout } from '@/stores/overlayDefaults';

import { LayoutPicker } from './LayoutPicker';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn().mockResolvedValue(null) }));
vi.mock('@manafishrov/ui/toaster', () => ({ toast: { create: vi.fn() } }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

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
  document.body.append(host);
  setConfigStore({
    ...configStore,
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
  vi.mocked(invoke).mockClear();
});

it('offers stored layouts by name and Piloting until it is saved', () => {
  dispose = render(() => <LayoutPicker />, host);

  expect(
    [...host.querySelectorAll('[data-part="item-text"]')].map((text) => text.textContent),
  ).toEqual(['Default', LONG_NAME, 'Piloting']);
  expect(radio('default').checked).toBe(true);
  expect(host.querySelector(`[title="${LONG_NAME}"]`)).not.toBeNull();
  // Keyboard focus lands on the radio input, which piloting input ignores.
  expect(isTextEntryTarget(radio('piloting'))).toBe(true);
});

it('switches layout and lets the cockpit reveal hidden instruments', () => {
  const onSelect = vi.fn();
  dispose = render(() => <LayoutPicker onSelect={onSelect} />, host);

  radio('piloting').click();

  return vi
    .waitFor(() => {
      expect(configStore.overlay.activeLayoutId).toBe('piloting');
    })
    .then(() => {
      expect(onSelect).toHaveBeenCalledOnce();
      expect(configStore.overlay.layouts.map((layout) => layout.id)).toEqual([
        'default',
        'survey',
        'piloting',
      ]);
      expect(radio('piloting').checked).toBe(true);
    });
});
