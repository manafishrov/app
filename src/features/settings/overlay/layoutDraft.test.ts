// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  createDefaultOverlayConfig,
  createDefaultOverlayLayout,
  createPilotingOverlayLayout,
} from '@/stores/overlayDefaults';
import {
  getRovOverlay,
  rovConfigStore,
  setRovConfigStore,
  type RovConfig,
} from '@/stores/rovConfig';

import { createLayoutDraft, type LayoutDraft } from './layoutDraft';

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

let dispose = (): void => {
  // Replaced by each test's root.
};

const draftFor = (): LayoutDraft =>
  createRoot((disposeRoot) => {
    dispose = disposeRoot;
    return createLayoutDraft();
  });

beforeEach(() => {
  mocks.setRovConfig.mockImplementation(confirmSave);
  setRovConfigStore({
    ...rovConfigStore,
    overlay: createDefaultOverlayConfig({ full: 'Full', piloting: 'Piloting' }),
  });
});

afterEach(() => {
  dispose();
  mocks.setRovConfig.mockReset();
});

it('resets Piloting to its own preset rather than the full layout', () => {
  const draft = draftFor();
  draft.remove('battery');
  draft.remove('attitude');

  draft.reset();

  expect(draft.layout).toEqual(createPilotingOverlayLayout('Piloting'));
  expect(getRovOverlay().layouts[0]).toEqual(createPilotingOverlayLayout('Piloting'));
  // The full layout is not touched by resetting Piloting.
  expect(getRovOverlay().layouts[1]).toEqual(createDefaultOverlayLayout('Full'));
});

it('resets the full layout to the full preset', () => {
  setRovConfigStore({
    ...rovConfigStore,
    overlay: { ...getRovOverlay(), activeLayoutId: 'default' },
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
  setRovConfigStore({
    ...rovConfigStore,
    overlay: { ...getRovOverlay(), activeLayoutId: 'default' },
  });

  expect(draft.layout.id).toBe('default');
  expect(draft.selectedId()).toBeUndefined();
});
