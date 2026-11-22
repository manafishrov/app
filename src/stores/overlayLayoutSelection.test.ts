import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { OverlayConfig } from '@/stores/overlayTypes';

import { setConnectionStatusStore } from '@/stores/connectionStatus';
import { createDefaultOverlayLayout, createPilotingOverlayLayout } from '@/stores/overlayDefaults';
import { rovConfigStore, setRovConfigStore, type RovConfig } from '@/stores/rovConfig';

import { isSwitchingLayout, switchOverlayLayout } from './overlayLayoutSelection';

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

/** An operator from before the Piloting preset: an edited full layout and one of their own. */
const existing = (): OverlayConfig => ({
  activeLayoutId: 'default',
  layouts: [
    { ...createDefaultOverlayLayout('Default'), widgets: [] },
    { ...createDefaultOverlayLayout('Night dive with a very long name'), id: 'dive' },
  ],
});

const withPiloting = (): OverlayConfig => ({
  activeLayoutId: 'piloting',
  layouts: [...existing().layouts, createPilotingOverlayLayout('Piloting')],
});

beforeEach(() => {
  setRovConfigStore({ ...rovConfigStore, overlay: existing() });
  setConnectionStatusStore({ isConnected: true, delay: 24 });
  mocks.setRovConfig.mockImplementation(confirmSave);
});

afterEach(() => {
  mocks.setRovConfig.mockReset();
});

it('adds Piloting once when an existing operator picks it, keeping every stored layout', () =>
  switchOverlayLayout('piloting')
    .then(() => {
      expect(mocks.setRovConfig).toHaveBeenLastCalledWith({ overlay: withPiloting() });
      expect(rovConfigStore.overlay).toEqual(withPiloting());
      return switchOverlayLayout('default');
    })
    .then(() => switchOverlayLayout('piloting'))
    .then(() => {
      // Choosing it again uses the saved copy instead of adding another.
      expect(rovConfigStore.overlay).toEqual(withPiloting());
    }));

it('saves nothing for the layout that is already active', () =>
  switchOverlayLayout('default').then(() => {
    expect(mocks.setRovConfig).not.toHaveBeenCalled();
  }));

it('saves nothing while the ROV is offline', () => {
  setConnectionStatusStore({ isConnected: false, delay: null });
  return switchOverlayLayout('dive').then(() => {
    expect(mocks.setRovConfig).not.toHaveBeenCalled();
  });
});

it('ignores a second choice while the first is still saving', () => {
  const saving: (() => void)[] = [];
  mocks.setRovConfig.mockImplementation(
    (patch) =>
      new Promise<void>((resolve) => {
        saving.push(() => {
          confirmSave(patch).then(resolve).catch(resolve);
        });
      }),
  );

  const first = switchOverlayLayout('dive');
  expect(isSwitchingLayout()).toBe(true);
  return switchOverlayLayout('piloting')
    .then(() => {
      for (const confirm of saving) {
        confirm();
      }
      return first;
    })
    .then(() => {
      expect(mocks.setRovConfig).toHaveBeenCalledOnce();
      expect(isSwitchingLayout()).toBe(false);
      expect(rovConfigStore.overlay).toEqual({ ...existing(), activeLayoutId: 'dive' });
    });
});

it('keeps the current layout when the ROV rejects the save', () => {
  mocks.setRovConfig.mockRejectedValue(new Error('ROV rejected the config'));

  return switchOverlayLayout('piloting').then(() => {
    expect(rovConfigStore.overlay).toEqual(existing());
    expect(isSwitchingLayout()).toBe(false);
  });
});
