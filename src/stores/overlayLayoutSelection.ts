import { createSignal } from 'solid-js';

import type { OverlayLayout } from '@/stores/overlayTypes';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { configStore, setConfig } from '@/stores/config';
import { createOverlayPresets } from '@/stores/overlayDefaults';
import { selectLayout } from '@/stores/overlayLayout';

const [undef] = [] as undefined[];

/** Factory layouts with localised names, built fresh so callers can keep them. */
export const overlayPresets = (): OverlayLayout[] =>
  createOverlayPresets({
    full: m.overlay_layout_full_name(),
    piloting: m.overlay_layout_piloting_name(),
  });

const [isSwitchingLayout, setIsSwitchingLayout] = createSignal(false);

/**
 * Makes a layout active. One switch at a time, so a quick second choice cannot
 * race the first save; a failed save is reverted and reported by `setConfig`.
 */
const switchOverlayLayout = (layoutId: string): Promise<void> => {
  if (isSwitchingLayout()) {
    return Promise.resolve();
  }
  const overlay = selectLayout(configStore.overlay, layoutId, overlayPresets());
  if (overlay === undef) {
    return Promise.resolve();
  }

  setIsSwitchingLayout(true);
  return setConfig({ overlay })
    .catch((error: unknown) => {
      logError('Failed to switch overlay layout:', error);
    })
    .finally(() => {
      setIsSwitchingLayout(false);
    });
};

export { isSwitchingLayout, switchOverlayLayout };
