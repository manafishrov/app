import { createSignal } from 'solid-js';

import type { OverlayLayout } from '@/stores/overlayTypes';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';
import { createOverlayPresets } from '@/stores/overlayDefaults';
import { selectLayout } from '@/stores/overlayLayout';
import { getRovOverlay } from '@/stores/rovConfig';
import { setRovConfig } from '@/tauri/rovConfig';

const [undef] = [] as undefined[];

/** Factory layouts with localised names, built fresh so callers can keep them. */
export const overlayPresets = (): OverlayLayout[] =>
  createOverlayPresets({
    full: m.overlay_layout_full_name(),
    piloting: m.overlay_layout_piloting_name(),
  });

const [isSwitchingLayout, setIsSwitchingLayout] = createSignal(false);

/**
 * Makes a layout active on the ROV, which stores the camera view. One switch at
 * a time, so a quick second choice cannot race the first save. Offline there is
 * nowhere to save it, so the choice is ignored.
 */
const switchOverlayLayout = (layoutId: string): Promise<void> => {
  if (isSwitchingLayout() || !connectionStatusStore.isConnected) {
    return Promise.resolve();
  }
  const overlay = selectLayout(getRovOverlay(), layoutId, overlayPresets());
  if (overlay === undef) {
    return Promise.resolve();
  }

  setIsSwitchingLayout(true);
  return setRovConfig({ overlay })
    .catch((error: unknown) => {
      logError('Failed to switch overlay layout:', error);
    })
    .finally(() => {
      setIsSwitchingLayout(false);
    });
};

export { isSwitchingLayout, switchOverlayLayout };
