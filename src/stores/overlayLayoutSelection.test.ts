// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { OverlayConfig } from '@/stores/overlayTypes';

import { setConnectionStatusStore } from '@/stores/connectionStatus';
import { createDefaultOverlayLayout } from '@/stores/overlayDefaults';
import { rovConfigStore, setRovConfigStore, type RovConfig } from '@/stores/rovConfig';
import { getRovOverlay } from '@/stores/rovOverlay';

import {
  createOverlayLayout,
  deleteOverlayLayout,
  isCustomLayout,
  renameOverlayLayout,
  switchOverlayLayout,
} from './overlayLayoutSelection';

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

/** A ROV with an edited Piloting layout and one layout of the operator's own. */
const existing = (): OverlayConfig => ({
  activeLayoutId: 'default',
  layouts: [
    { ...createDefaultOverlayLayout('Default'), widgets: [] },
    { ...createDefaultOverlayLayout('Night dive'), id: 'dive' },
  ],
});

const shownIds = (): string[] => getRovOverlay().layouts.map((layout) => layout.id);

beforeEach(() => {
  localStorage.clear();
  setRovConfigStore({ ...rovConfigStore, overlay: existing() });
  setConnectionStatusStore({ isConnected: true, delay: 24 });
  mocks.setRovConfig.mockImplementation(confirmSave);
  switchOverlayLayout('default');
});

afterEach(() => {
  mocks.setRovConfig.mockReset();
});

it('offers the factory presets the ROV has not stored, after its own layouts', () => {
  expect(shownIds()).toEqual(['default', 'dive', 'viewing']);
});

it('switches layout on this device only, without saving to the ROV, even offline', () => {
  setConnectionStatusStore({ isConnected: false, delay: null });

  switchOverlayLayout('viewing');

  expect(getRovOverlay().activeLayoutId).toBe('viewing');
  expect(localStorage.getItem('manafish:overlay-layout')).toBe('viewing');
  expect(mocks.setRovConfig).not.toHaveBeenCalled();
});

it('ignores a layout that does not exist', () => {
  switchOverlayLayout('missing');

  expect(getRovOverlay().activeLayoutId).toBe('default');
});

it('adds a copy of the layout in use, saves it to the ROV and shows it', () =>
  createOverlayLayout('Survey').then(() => {
    expect(shownIds()).toEqual(['default', 'dive', 'viewing', 'layout-1']);
    const overlay = getRovOverlay();
    expect(overlay.activeLayoutId).toBe('layout-1');
    expect(overlay.layouts.find((layout) => layout.id === 'layout-1')).toMatchObject({
      name: 'Survey',
      widgets: [],
    });
    expect(mocks.setRovConfig).toHaveBeenCalledOnce();
  }));

it('renames a layout and deletes only the ones the operator made', () =>
  renameOverlayLayout('dive', 'Wreck dive')
    .then(() => deleteOverlayLayout('default'))
    .then(() => {
      // A factory preset cannot be deleted.
      expect(isCustomLayout('default')).toBe(false);
      expect(shownIds()).toEqual(['default', 'dive', 'viewing']);
      switchOverlayLayout('dive');
      return deleteOverlayLayout('dive');
    })
    .then(() => {
      expect(shownIds()).toEqual(['default', 'viewing']);
      // The deleted layout was on screen, so the ROV's own takes over.
      expect(getRovOverlay().activeLayoutId).toBe('default');
    }));

it('changes nothing while the ROV that stores the layouts is offline', () => {
  setConnectionStatusStore({ isConnected: false, delay: null });

  return createOverlayLayout('Survey')
    .then(() => renameOverlayLayout('dive', 'Renamed'))
    .then(() => {
      expect(mocks.setRovConfig).not.toHaveBeenCalled();
      expect(shownIds()).toEqual(['default', 'dive', 'viewing']);
    });
});
