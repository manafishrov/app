import { unwrap } from 'solid-js/store';

import type { DetectionModelInfo } from '@/tauri/detection';

import { configStore, setConfigStore, type Config } from '@/stores/config';
import { setDetectionStore } from '@/stores/detection';
import { addLayout, getActiveLayout } from '@/stores/overlayLayout';
import { overlayPresets } from '@/stores/overlayLayoutSelection';
import { rovConfigStore, setRovConfigStore } from '@/stores/rovConfig';
import { getRovOverlay } from '@/stores/rovOverlay';

/*
 * States that show the settings a page hides behind a search fallback, for the
 * settings search drift test.
 */

export type Reveal = {
  /** Runs after the fixture is set up and before the page renders. */
  before: () => void;
  /** Runs once the page has rendered and settled. */
  after: ((page: HTMLElement) => void) | null;
};

const MODEL: DetectionModelInfo = {
  id: 'test-model',
  name: 'Test model',
  fileSize: 1,
  importedAt: 0,
  classes: ['fish'],
  inputWidth: 1,
  inputHeight: 1,
  description: null,
  author: null,
  license: null,
};

const noop = (): void => {
  // The fixture already shows these settings.
};

const patchConfig = (patch: Partial<Config>): void => {
  setConfigStore({ ...structuredClone(unwrap(configStore)), ...patch });
};

const addCustomLayout = (): void => {
  const overlay = getRovOverlay();
  const active = getActiveLayout(overlay);
  if (!active) {
    throw new Error('No active overlay layout');
  }
  setRovConfigStore({
    ...unwrap(rovConfigStore),
    overlay: addLayout(overlay, { ...active, name: 'Test layout' }, overlayPresets()),
  });
};

const openModelCatalog = (page: HTMLElement): void => {
  const toggle = page.querySelector<HTMLButtonElement>(
    '[data-setting-id="detection.models"] button[aria-expanded="false"]',
  );
  if (!toggle) {
    throw new Error('No model catalog toggle');
  }
  toggle.click();
};

/**
 * How to show the settings that hide behind each fallback, such as the manual
 * bitrate while automatic bitrate is on, keyed by the fallback.
 */
export const REVEALS: Record<string, Reveal> = {
  'camera.automaticBitrate': {
    before: () => {
      patchConfig({ automaticBitrate: false });
    },
    after: null,
  },
  'controls.touch.enabled': {
    before: () => {
      patchConfig({ touchControls: { ...configStore.touchControls, enabled: true } });
    },
    after: null,
  },
  // The fixture already connects and selects a controller.
  'controls.gamepad.controller': { before: noop, after: null },
  'view.layouts': { before: addCustomLayout, after: null },
  'detection.models': { before: noop, after: openModelCatalog },
  'detection.model': {
    before: () => {
      setDetectionStore('models', [MODEL]);
      patchConfig({ detection: { ...configStore.detection, modelId: MODEL.id } });
    },
    after: null,
  },
};

export const NO_REVEAL: Reveal = { before: noop, after: null };

/** Undoes what a reveal set outside the config store. */
export const resetRevealedState = (): void => {
  setRovConfigStore({ ...unwrap(rovConfigStore), overlay: null });
  setDetectionStore('models', []);
};
