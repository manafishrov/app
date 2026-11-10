// @vitest-environment happy-dom
import { invoke } from '@tauri-apps/api/core';
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { configStore, setConfigStore } from '@/stores/config';
import {
  createDefaultOverlayConfig,
  createDefaultOverlayLayout,
  createPilotingOverlayLayout,
} from '@/stores/overlayDefaults';

import { createLayoutDraft, type LayoutDraft } from './layoutDraft';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn().mockResolvedValue(null) }));
vi.mock('@manafishrov/ui/toaster', () => ({ toast: { create: vi.fn() } }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

let dispose = (): void => {
  // Replaced by each test's root.
};

const draftFor = (): LayoutDraft =>
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    return createLayoutDraft();
  });

beforeEach(() => {
  setConfigStore({
    ...configStore,
    overlay: createDefaultOverlayConfig({ full: 'Full', piloting: 'Piloting' }),
  });
});

afterEach(() => {
  dispose();
  vi.mocked(invoke).mockClear();
});

it('resets Piloting to its own preset rather than the full layout', () => {
  const draft = draftFor();
  draft.remove('battery');
  draft.remove('attitude');

  draft.reset();

  expect(draft.layout).toEqual(createPilotingOverlayLayout('Piloting'));
  expect(configStore.overlay.layouts[0]).toEqual(createPilotingOverlayLayout('Piloting'));
  // The full layout is not touched by resetting Piloting.
  expect(configStore.overlay.layouts[1]).toEqual(createDefaultOverlayLayout('Full'));
});

it('resets the full layout to the full preset', () => {
  setConfigStore({
    ...configStore,
    overlay: { ...configStore.overlay, activeLayoutId: 'default' },
  });
  const draft = draftFor();
  draft.remove('thruster-rpm-1');

  draft.reset();

  expect(draft.layout).toEqual(createDefaultOverlayLayout('Full'));
});

it('drops the widget selection when the edited layout changes', () => {
  const draft = draftFor();
  draft.setSelectedId('attitude');
  expect(draft.selectedWidget()).toMatchObject({ id: 'attitude' });

  // Both layouts have an `attitude`, so a kept selection would point at the wrong one.
  setConfigStore({
    ...configStore,
    overlay: { ...configStore.overlay, activeLayoutId: 'default' },
  });

  expect(draft.layout.id).toBe('default');
  expect(draft.selectedId()).toBeUndefined();
});
