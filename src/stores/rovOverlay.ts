import type { OverlayConfig } from '@/stores/overlayTypes';

import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { createDefaultOverlayConfig, VIEWING_OVERLAY_LAYOUT_ID } from '@/stores/overlayDefaults';
import { deviceLayoutId } from '@/stores/overlayLayoutChoice';
import { rovConfigStore } from '@/stores/rovConfig';

const factoryOverlay = (): OverlayConfig =>
  createDefaultOverlayConfig({
    piloting: m.overlay_layout_piloting_name(),
    viewing: m.overlay_layout_viewing_name(),
  });

/**
 * The layouts saved on the ROV, with any factory preset it lacks, and this
 * device's choice of which one to show. A device that has not chosen starts on
 * Viewing if it is a phone or tablet and on the ROV's own layout otherwise.
 */
export const getRovOverlay = (): OverlayConfig => {
  const factory = factoryOverlay();
  const stored = rovConfigStore.overlay ?? factory;
  const layouts = [
    ...stored.layouts,
    ...factory.layouts.filter(
      (preset) => !stored.layouts.some((layout) => layout.id === preset.id),
    ),
  ];
  const wanted = deviceLayoutId() ?? (isMobile ? VIEWING_OVERLAY_LAYOUT_ID : stored.activeLayoutId);
  return {
    activeLayoutId: layouts.some((layout) => layout.id === wanted) ? wanted : stored.activeLayoutId,
    layouts,
  };
};
