import { setupCapabilityListeners } from '@/tauri/capabilities';
import { setupConnectionListener } from '@/tauri/connection';
import { DisposableStack, type CleanupFn } from '@/tauri/core';
import { setupEscScanListener } from '@/tauri/escFirmware';
import { setupGamepadListener } from '@/tauri/gamepad';
import { setupLogsListener } from '@/tauri/logs';
import { setupRovConfigListener, setupRovFirmwareVersionListener } from '@/tauri/rovConfig';
import { setupFirmwareDownloadListener, setupFirmwareFlashListener } from '@/tauri/sdFlash';
import { setupToastListener } from '@/tauri/toast';

export { flashMcuFirmware } from '@/tauri/mcuFirmware';
export { flashEscFirmware, flashEscs, scanEscs } from '@/tauri/escFirmware';
export { getConfig, setConfig, stageConfig } from '@/tauri/config';
export { setDesiredDepth } from '@/tauri/desiredDepth';
export { initializeVideoDirectory, recoverTempRecordings, saveRecording } from '@/tauri/recording';
export { importRovConfig, requestRovConfig, setRovConfig } from '@/tauri/rovConfig';
export { updateRovConnection } from '@/tauri/rovConnection';
export {
  cancelFirmwareFlash,
  loadFirmwareVersions,
  refreshFlashDrives,
  selectFlashDrive,
  isSelectedFlashDrive,
  startFirmwareFlash,
} from '@/tauri/sdFlash';
export { deactivateDirectionVector, sendDirectionVector } from '@/tauri/directionVector';
export { toggleAutoStabilization, toggleDepthHold } from '@/tauri/stabilization';
export { playConfirmHaptic } from '@/tauri/gamepad';
export {
  checkForAppUpdates,
  installAppReleaseVersion,
  installAppUpdate,
  isUpdaterEnabled,
  loadAppReleases,
} from '@/tauri/updater';
export { closeSplashscreen } from '@/tauri/window';

const listeners = [
  setupConnectionListener,
  setupEscScanListener,
  setupFirmwareDownloadListener,
  setupFirmwareFlashListener,
  setupGamepadListener,
  setupLogsListener,
  setupRovConfigListener,
  setupCapabilityListeners,
  setupRovFirmwareVersionListener,
  setupToastListener,
];

export const setupAllListeners = (): Promise<CleanupFn> => {
  const disposables = new DisposableStack();

  return Promise.all(listeners.map((setup) => setup())).then((unlisteners) => {
    for (const cleanup of unlisteners) {
      disposables.add(cleanup);
    }

    return () => {
      disposables.dispose();
    };
  });
};
