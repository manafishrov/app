import { createSignal } from 'solid-js';

import type { OverlayConfig, OverlayLayout } from '@/stores/overlayTypes';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';
import { createOverlayPresets } from '@/stores/overlayDefaults';
import { addLayout, getActiveLayout, removeLayout, renameLayout } from '@/stores/overlayLayout';
import { setDeviceLayoutId } from '@/stores/overlayLayoutChoice';
import { getRovOverlay } from '@/stores/rovOverlay';
import { setRovConfig } from '@/tauri/rovConfig';

const [undef] = [] as undefined[];

/** Factory layouts with localised names, built fresh so callers can keep them. */
export const overlayPresets = (): OverlayLayout[] =>
  createOverlayPresets({
    piloting: m.overlay_layout_piloting_name(),
    viewing: m.overlay_layout_viewing_name(),
  });

const [isSwitchingLayout, setIsSwitchingLayout] = createSignal(false);

/**
 * Saves a changed set of layouts to the ROV, which stores the camera view. One
 * change at a time, so a quick second choice cannot race the first save. Offline
 * there is nowhere to save it, so the change is ignored.
 */
const saveOverlay = (overlay: OverlayConfig | undefined): Promise<void> => {
  if (overlay === undef || isSwitchingLayout() || !connectionStatusStore.isConnected) {
    return Promise.resolve();
  }
  setIsSwitchingLayout(true);
  return setRovConfig({ overlay })
    .catch((error: unknown) => {
      logError('Failed to save overlay layouts:', error);
    })
    .finally(() => {
      setIsSwitchingLayout(false);
    });
};

/** Shows a layout on this device. Nothing is saved to the ROV, so it works offline too. */
const switchOverlayLayout = (layoutId: string): void => {
  if (getRovOverlay().layouts.some((layout) => layout.id === layoutId)) {
    setDeviceLayoutId(layoutId);
  }
};

/** Whether a layout is one the user made, rather than a factory preset. */
export const isCustomLayout = (layoutId: string): boolean =>
  !overlayPresets().some((preset) => preset.id === layoutId);

/** Starts a new layout as a copy of the one in use and switches to it. */
export const createOverlayLayout = (name: string): Promise<void> => {
  const overlay = getRovOverlay();
  const active = getActiveLayout(overlay);
  if (active === undef || !connectionStatusStore.isConnected) {
    return Promise.resolve();
  }
  const next = addLayout(overlay, { ...active, name }, overlayPresets());
  return saveOverlay(next).then(() => {
    switchOverlayLayout(next.activeLayoutId);
  });
};

export const renameOverlayLayout = (layoutId: string, name: string): Promise<void> =>
  saveOverlay(renameLayout(getRovOverlay(), layoutId, name));

/** Deletes a layout the user made. Factory presets are reset instead. */
export const deleteOverlayLayout = (layoutId: string): Promise<void> =>
  saveOverlay(isCustomLayout(layoutId) ? removeLayout(getRovOverlay(), layoutId) : undef);

export { isSwitchingLayout, switchOverlayLayout };
