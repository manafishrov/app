// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  createDefaultOverlayConfig,
  createDefaultOverlayLayout,
  createViewingOverlayLayout,
} from '@/stores/overlayDefaults';
import { rovConfigStore, setRovConfigStore, type RovConfig } from '@/stores/rovConfig';
import { getRovOverlay } from '@/stores/rovOverlay';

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
    overlay: createDefaultOverlayConfig({ piloting: 'Piloting', viewing: 'Viewing' }),
  });
});

afterEach(() => {
  dispose();
  mocks.setRovConfig.mockReset();
});

const activate = (layoutId: string): void => {
  setRovConfigStore({
    ...rovConfigStore,
    overlay: { ...getRovOverlay(), activeLayoutId: layoutId },
  });
};

it('resets Viewing to its own preset rather than the Piloting one', () => {
  activate('viewing');
  const draft = draftFor();
  draft.remove('battery');
  draft.remove('depth');

  draft.reset();

  expect(draft.layout).toEqual(createViewingOverlayLayout('Viewing'));
  expect(getRovOverlay().layouts[1]).toEqual(createViewingOverlayLayout('Viewing'));
  // Piloting is not touched by resetting Viewing.
  expect(getRovOverlay().layouts[0]).toEqual(createDefaultOverlayLayout('Piloting'));
});

it('resets Piloting to the Piloting preset', () => {
  const draft = draftFor();
  draft.remove('thruster-rpm-1');

  draft.reset();

  expect(draft.layout).toEqual(createDefaultOverlayLayout('Piloting'));
});

it('drops the widget selection when the edited layout changes', () => {
  const draft = draftFor();
  draft.setSelectedId('depth');
  expect(draft.selectedWidget()).toMatchObject({ id: 'depth' });

  // Both layouts have a `depth`, so a kept selection would point at the wrong one.
  activate('viewing');

  expect(draft.layout.id).toBe('viewing');
  expect(draft.selectedId()).toBeUndefined();
});
