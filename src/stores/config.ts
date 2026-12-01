import { toast } from '@manafishrov/ui/toaster';
import { invoke } from '@tauri-apps/api/core';
import { createStore, reconcile, unwrap } from 'solid-js/store';

import type { Config, GamepadBindings, KeyboardBindings } from '@/stores/configTypes';

import { logError } from '@/lib/log';
import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';
export { ExecutionProviderPreference, TouchControlsSize } from '@/stores/configTypes';

const createNullKeyboardBindings = (): KeyboardBindings => ({
  surgeForward: null,
  surgeBackward: null,
  swayRight: null,
  swayLeft: null,
  heaveUp: null,
  heaveDown: null,
  pitchUp: null,
  pitchDown: null,
  yawRight: null,
  yawLeft: null,
  rollLeft: null,
  rollRight: null,
  action1Positive: null,
  action1Negative: null,
  action2Positive: null,
  action2Negative: null,
  autoStabilization: null,
  depthHold: null,
  desiredDepthEntry: null,
  desiredDepthIncrease: null,
  desiredDepthDecrease: null,
  record: null,
  objectDetection: null,
  takePhoto: null,
});

const createNullGamepadBindings = (): GamepadBindings => ({
  surgeForward: null,
  surgeBackward: null,
  swayRight: null,
  swayLeft: null,
  heaveUp: null,
  heaveDown: null,
  pitchUp: null,
  pitchDown: null,
  yawRight: null,
  yawLeft: null,
  rollLeft: null,
  rollRight: null,
  action1Positive: null,
  action1Negative: null,
  action2Positive: null,
  action2Negative: null,
  autoStabilization: null,
  depthHold: null,
  desiredDepthEntry: null,
  desiredDepthIncrease: null,
  desiredDepthDecrease: null,
  record: null,
  objectDetection: null,
  takePhoto: null,
});

const defaultConfig: Config = {
  appVersion: m.common_not_available(),
  videoDirectory: '~/Movies/Manafish',
  photoDirectory: '~/Pictures/Manafish',
  checkForAppUpdatesOnStartup: true,
  ipAddress: '10.10.10.10',
  webrtcSignalingApiPort: 1984,
  webrtcSignalingApiPath: '/api/webrtc?src=cam',
  webSocketPort: 9000,
  automaticBitrate: true,
  keyboard: createNullKeyboardBindings(),
  customActions: [],
  selectedGamepadId: null,
  gamepad: {},
  detection: {
    enabled: false,
    modelId: null,
    executionProvider: 'auto',
    confidenceThreshold: 0.4,
    classFilters: {},
    showLabels: true,
    showTrackIds: false,
  },
  touchControls: {
    // A touch screen laptop is usually driven with a mouse, so sticks are opt-in there.
    enabled: isMobile,
    hideWithGamepad: true,
    size: 'medium',
    swapSides: false,
  },
  dismissedCompatibilityWarnings: [],
};

const [configStore, setConfigStoreInternal] = createStore<Config>(defaultConfig);

const setConfigStore = (value: Config): void => {
  setConfigStoreInternal(reconcile(value));
};

const getConfig = (): Promise<void> =>
  invoke<Config>('get_config')
    .then((payload) => {
      setConfigStore(payload);
    })
    .catch((error: unknown) => {
      logError('Failed to get config:', error);
      toast.create({ title: m.toasts_failed_to_get_config(), type: 'error' });
    });

let saveTail: Promise<void> | null = null;
let savedConfig = structuredClone(unwrap(configStore));
const pendingPatches: Partial<Config>[] = [];

const persistConfigPatch = (patch: Partial<Config>): Promise<void> => {
  const payload = { ...savedConfig, ...patch };
  return invoke('set_config', { payload })
    .then(() => {
      savedConfig = payload;
    })
    .catch((error: unknown) => {
      logError('Failed to set config:', error);
      toast.create({ title: m.toasts_failed_to_set_config_reverted(), type: 'error' });
      throw error;
    })
    .finally(() => {
      pendingPatches.shift();
      // Preserve later optimistic edits when this write fails.
      const visible = { ...savedConfig };
      for (const pending of pendingPatches) {
        Object.assign(visible, pending);
      }
      // Reconcile must never own queued patches or the successful disk snapshot.
      setConfigStore(structuredClone(visible));
    });
};

const setConfig = (newConfigOptions: Partial<Config>): Promise<void> => {
  if (saveTail === null) {
    savedConfig = structuredClone(unwrap(configStore));
  }
  const patch = structuredClone(unwrap(newConfigOptions));
  pendingPatches.push(patch);
  // Show queued edits immediately so later nested edits use the latest input.
  setConfigStore(structuredClone({ ...unwrap(configStore), ...patch }));

  const write =
    saveTail === null ? persistConfigPatch(patch) : saveTail.then(() => persistConfigPatch(patch));
  const finish = (): void => {
    if (pendingPatches.length === 0) {
      saveTail = null;
    }
  };
  // Only the caller receives the rejection; the queue always continues.
  saveTail = write.then(finish, finish);
  return write;
};

export {
  configStore,
  setConfigStore,
  getConfig,
  setConfig,
  defaultConfig,
  createNullKeyboardBindings,
  createNullGamepadBindings,
};
export type {
  KeyboardKey,
  GamepadInputType,
  KeyboardInput,
  GamepadInput,
  KeyboardBindings,
  GamepadBindings,
  CustomActionBinding,
  DetectionConfig,
  TouchControlsConfig,
  Config,
} from '@/stores/configTypes';
