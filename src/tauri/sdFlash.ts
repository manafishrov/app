import { toast } from '@manafishrov/ui/toaster';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

import { LEGACY_FIRMWARE_VERSION } from '@/lib/compatibility';
import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import {
  PipelineStatus,
  VersionsStatus,
  findVersionEntry,
  isPipelineRunning,
  sdFlashStore,
  setSdFlashFlashState,
  setSdFlashState,
  setVersions,
  type FirmwareArtifact,
  type FirmwareRelease,
  type FirmwareReleaseManifest,
  type FlashDrive,
} from '@/stores/sdFlash';

let attempt = 0;
const FIRMWARE_REPO_URL = 'https://github.com/manafishrov/firmware';
const FIRMWARE_S3_BASE = 'https://s3.manafishrov.com/manafishrov-firmware/releases';
const ARTIFACT_PREFIX = 'pi3-imx477';
const DOWNLOAD_PROGRESS_EVENT = 'firmware_download_progress';
const FLASH_PROGRESS_EVENT = 'firmware_flash_progress';
const [UNSET]: undefined[] = [];

const manifestUrlForVersion = (version: string): string =>
  `${FIRMWARE_S3_BASE}/${version}/${ARTIFACT_PREFIX}-${version}.json`;

type DownloadProgressPayload = {
  version: string;
  phase: 'downloading' | 'verifying' | 'completed';
  percent: number;
  bytesDone: number;
  totalBytes: number;
};

type FlashProgressPayload = {
  phase: string;
  bytesWritten: number;
  totalBytes: number;
  bytesPerSecond: number;
};

const findSdImage = (manifest: FirmwareReleaseManifest): FirmwareArtifact | undefined =>
  manifest.artifacts.find((artifact) => artifact.kind === 'sd-image');

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const isTerminalStatus = (status: string): boolean =>
  status === PipelineStatus.flashed ||
  status === PipelineStatus.cancelled ||
  status === PipelineStatus.error;

export const loadFirmwareVersions = (): Promise<void> => {
  setSdFlashState({ versionsStatus: VersionsStatus.loading, versionsError: UNSET });
  return invoke<FirmwareRelease[]>('list_firmware_releases', {
    payload: { repoUrl: FIRMWARE_REPO_URL, legacyTag: `v${LEGACY_FIRMWARE_VERSION}` },
  })
    .then((releases) => {
      const entries = releases.map((release) => ({
        version: release.version,
        publishedAt: release.publishedAt,
        prerelease: release.prerelease,
        legacy: release.legacy,
        ...(typeof release.releaseNotes === 'string' ? { releaseNotes: release.releaseNotes } : {}),
      }));
      setVersions(entries);
      setSdFlashState({ versionsStatus: VersionsStatus.ready });
    })
    .catch((error: unknown) => {
      logError('Failed to load firmware versions:', error);
      setSdFlashState({ versionsStatus: VersionsStatus.error, versionsError: errorMessage(error) });
    });
};

const fetchManifest = (version: string): Promise<FirmwareReleaseManifest> =>
  invoke<FirmwareReleaseManifest>('fetch_firmware_manifest', {
    payload: { manifestUrl: manifestUrlForVersion(version) },
  });

const downloadStatus = (phase: DownloadProgressPayload['phase']): PipelineStatus => {
  if (phase === 'completed') {
    return PipelineStatus.preparing;
  }
  return phase === 'verifying' ? PipelineStatus.verifying : PipelineStatus.downloading;
};

export const setupFirmwareDownloadListener = (): Promise<UnlistenFn> =>
  listen<DownloadProgressPayload>(DOWNLOAD_PROGRESS_EVENT, ({ payload }) => {
    if (sdFlashStore.flash.activeVersion !== payload.version) {
      return;
    }

    if (isTerminalStatus(sdFlashStore.flash.status)) {
      return;
    }

    setSdFlashFlashState({
      status: downloadStatus(payload.phase),
      downloadPercent: payload.percent,
      totalBytes: payload.totalBytes,
    });
  });

export const setupFirmwareFlashListener = (): Promise<UnlistenFn> =>
  listen<FlashProgressPayload>(FLASH_PROGRESS_EVENT, ({ payload }) => {
    if (isTerminalStatus(sdFlashStore.flash.status)) {
      return;
    }

    if (payload.phase === 'flashing') {
      setSdFlashFlashState({
        status: PipelineStatus.flashing,
        bytesWritten: payload.bytesWritten,
        totalBytes: payload.totalBytes,
        bytesPerSecond: payload.bytesPerSecond,
      });
    } else if (payload.phase === 'verifying') {
      setSdFlashFlashState({
        status: PipelineStatus.flashingVerifying,
        bytesWritten: payload.bytesWritten,
        totalBytes: payload.totalBytes,
      });
    } else if (payload.phase === 'decompressing' || payload.phase === 'starting') {
      setSdFlashFlashState({ status: PipelineStatus.checkingImage });
    }
  });

const isSameDrive = (left: FlashDrive, right: FlashDrive): boolean =>
  left.device === right.device &&
  left.size === right.size &&
  left.description === right.description;

/** A refresh keeps the selection only while the same disk is still at its path. */
const keepSelection = (drives: FlashDrive[]): FlashDrive | undefined => {
  const selected = sdFlashStore.selectedDrive;
  return selected && drives.some((drive) => isSameDrive(drive, selected)) ? selected : UNSET;
};

export const refreshFlashDrives = (): Promise<void> =>
  invoke<FlashDrive[]>('list_flash_drives')
    .then((drives) => {
      setSdFlashState({ drives, drivesError: UNSET, selectedDrive: keepSelection(drives) });
    })
    .catch((error: unknown) => {
      logError('Failed to list flash drives:', error);
      setSdFlashState({ drives: [], drivesError: errorMessage(error), selectedDrive: UNSET });
    });

export const selectFlashDrive = (drive?: FlashDrive): void => {
  setSdFlashState({ selectedDrive: drive });
};

export const isSelectedFlashDrive = (drive: FlashDrive): boolean => {
  const selected = sdFlashStore.selectedDrive;
  return selected !== UNSET && isSameDrive(drive, selected);
};

const writeImage = (
  version: string,
  drive: FlashDrive,
  artifact: FirmwareArtifact,
): Promise<void> => {
  setSdFlashFlashState({ status: PipelineStatus.downloading, totalBytes: artifact.size });
  return invoke<undefined>('flash_image', {
    payload: {
      device: drive.device,
      size: drive.size,
      artifact: {
        version,
        artifactUrl: artifact.url,
        signatureUrl: artifact.signature ? artifact.signature.url : UNSET,
        fileName: artifact.name,
        sha256: artifact.sha256,
        size: artifact.size,
      },
    },
  }).then(() => {
    setSdFlashFlashState({ status: PipelineStatus.flashed });
    invoke<undefined>('cleanup_firmware_cache', {
      payload: { keepFileName: artifact.name },
    }).catch((error: unknown) => {
      logError('Failed to clean firmware cache:', error);
    });
  });
};

const createMissingArtifactError = (): Error =>
  new Error('Firmware manifest has no SD image artifact.');

const requireSdImage = (manifest: FirmwareReleaseManifest, version: string): FirmwareArtifact => {
  if (manifest.version !== version || manifest.product !== ARTIFACT_PREFIX) {
    throw new Error('The firmware manifest does not match the selected release or Pi model.');
  }
  const artifact = findSdImage(manifest);
  if (!artifact) {
    throw createMissingArtifactError();
  }

  return artifact;
};

const initializeFlashState = (version: string): void => {
  setSdFlashFlashState({
    status: PipelineStatus.fetchingManifest,
    activeVersion: version,
    downloadPercent: 0,
    bytesWritten: 0,
    totalBytes: 0,
    bytesPerSecond: 0,
    error: UNSET,
  });
};

const showCancelled = (): void => {
  setSdFlashFlashState({ status: PipelineStatus.cancelled });
  toast.create({ title: m.sd_flash_flash_status_cancelled(), type: 'info' });
};

const handleFlashFailure = (error: unknown): void => {
  const message = errorMessage(error);
  if (message === 'Flash cancelled') {
    showCancelled();
    return;
  }
  logError('Flash pipeline failed:', error);
  setSdFlashFlashState({ status: PipelineStatus.error, error: message });
  toast.create({ title: message, type: 'error' });
};

export const startFirmwareFlash = (version: string): Promise<void> => {
  const drive = sdFlashStore.selectedDrive;
  if (isPipelineRunning() || !findVersionEntry(version) || !drive) {
    return Promise.resolve();
  }

  attempt += 1;
  const current = attempt;
  initializeFlashState(version);
  return fetchManifest(version)
    .then((manifest) => {
      if (attempt !== current) {
        return;
      }
      return writeImage(version, drive, requireSdImage(manifest, version));
    })
    .catch((error: unknown) => {
      if (current === attempt) {
        handleFlashFailure(error);
      }
    });
};

export const cancelFirmwareFlash = (): Promise<void> => {
  if (sdFlashStore.flash.status === PipelineStatus.fetchingManifest) {
    attempt += 1;
    showCancelled();
    return Promise.resolve();
  }
  // Keep retry disabled until the native writer has actually exited.
  return invoke<undefined>('cancel_flash').catch((error: unknown) => {
    logError('Cancel flash failed:', error);
    toast.create({ title: errorMessage(error), type: 'error' });
  });
};
