import { invoke } from '@tauri-apps/api/core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { OverlayConfig } from '@/stores/overlayTypes';

import { configStore, setConfigStore } from '@/stores/config';
import { createDefaultOverlayLayout, createPilotingOverlayLayout } from '@/stores/overlayDefaults';

import { isSwitchingLayout, switchOverlayLayout } from './overlayLayoutSelection';

const mocks = vi.hoisted(() => ({ createToast: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@manafishrov/ui/toaster', () => ({ toast: { create: mocks.createToast } }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

const invokeMock = vi.mocked(invoke);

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
  setConfigStore({ ...configStore, overlay: existing() });
});

afterEach(() => {
  invokeMock.mockReset();
  mocks.createToast.mockReset();
});

it('adds Piloting once when an existing operator picks it, keeping every stored layout', () => {
  invokeMock.mockResolvedValue(null);

  return switchOverlayLayout('piloting')
    .then(() => {
      const [command, args] = invokeMock.mock.lastCall ?? [];
      expect(command).toBe('set_config');
      expect(args).toMatchObject({ payload: { overlay: withPiloting() } });
      expect(configStore.overlay).toEqual(withPiloting());
      return switchOverlayLayout('default');
    })
    .then(() => switchOverlayLayout('piloting'))
    .then(() => {
      // Choosing it again uses the saved copy instead of adding another.
      expect(configStore.overlay).toEqual(withPiloting());
    });
});

it('saves nothing for the layout that is already active', () =>
  switchOverlayLayout('default').then(() => {
    expect(invokeMock).not.toHaveBeenCalled();
  }));

it('ignores a second choice while the first is still saving', () => {
  const saving: ((value: null) => void)[] = [];
  invokeMock.mockReturnValue(
    new Promise((resolve) => {
      saving.push(resolve);
    }),
  );

  const first = switchOverlayLayout('dive');
  expect(isSwitchingLayout()).toBe(true);
  return switchOverlayLayout('piloting')
    .then(() => {
      for (const resolve of saving) {
        resolve(null);
      }
      return first;
    })
    .then(() => {
      expect(invokeMock).toHaveBeenCalledOnce();
      expect(isSwitchingLayout()).toBe(false);
      expect(configStore.overlay).toEqual({ ...existing(), activeLayoutId: 'dive' });
    });
});

it('reverts the selection and reports it when the save fails', () => {
  invokeMock.mockRejectedValue(new Error('disk full'));

  return switchOverlayLayout('piloting').then(() => {
    expect(configStore.overlay).toEqual(existing());
    expect(mocks.createToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error' }));
    expect(isSwitchingLayout()).toBe(false);
  });
});
