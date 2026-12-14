import { invoke } from '@tauri-apps/api/core';
import { beforeEach, expect, it, vi } from 'vitest';

import {
  PipelineStatus,
  setSdFlashFlashState,
  isPipelineRunning,
  setVersions,
  sdFlashStore,
  setSdFlashState,
  type FlashDrive,
} from '@/stores/sdFlash';

import {
  cancelFirmwareFlash,
  startFirmwareFlash,
  isSelectedFlashDrive,
  refreshFlashDrives,
  selectFlashDrive,
} from './sdFlash';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));
vi.mock('@manafishrov/ui/toaster', () => ({ toast: { create: vi.fn() } }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

const card = (size: number, description = 'SD Card'): FlashDrive => ({
  device: '/dev/sdb',
  rawDevice: '/dev/sdb',
  description,
  size,
  blockSize: 512,
  isReadOnly: false,
  isRemovable: true,
  isUSB: true,
  isCard: false,
  isSystem: false,
  mountpoints: [],
});

const listDrives = (drives: FlashDrive[]): Promise<void> => {
  vi.mocked(invoke).mockResolvedValueOnce(drives);
  return refreshFlashDrives();
};

const SELECTED_SIZE = 32_000_000_000;
const OTHER_SIZE = 64_000_000_000;

beforeEach(() => {
  vi.mocked(invoke).mockReset();
  setSdFlashFlashState({ status: PipelineStatus.idle });
  setSdFlashState({ drives: [] });
  selectFlashDrive();
});

it('keeps the selection while the same card stays at its path', () =>
  listDrives([card(SELECTED_SIZE)])
    .then(() => {
      selectFlashDrive(card(SELECTED_SIZE));
      return listDrives([card(SELECTED_SIZE)]);
    })
    .then(() => {
      expect(sdFlashStore.selectedDrive).toEqual(card(SELECTED_SIZE));
      expect(isSelectedFlashDrive(card(SELECTED_SIZE))).toBe(true);
    }));

it('drops the selection when another card takes the selected path', () =>
  listDrives([card(SELECTED_SIZE)])
    .then(() => {
      selectFlashDrive(card(SELECTED_SIZE));
      return listDrives([card(OTHER_SIZE)]);
    })
    .then(() => {
      expect(sdFlashStore.selectedDrive).toBeUndefined();
      expect(isSelectedFlashDrive(card(OTHER_SIZE))).toBe(false);
    }));

it('drops the selection when the card is removed', () =>
  listDrives([card(SELECTED_SIZE)])
    .then(() => {
      selectFlashDrive(card(SELECTED_SIZE));
      return listDrives([]);
    })
    .then(() => {
      expect(sdFlashStore.selectedDrive).toBeUndefined();
    }));

const version = '1.3.0';
const manifest = {
  version,
  product: 'pi3-imx477',
  artifacts: [{ kind: 'sd-image', name: 'pi.img.zst', size: 123, url: 'url', sha256: 'hash' }],
};
const selectImage = (): void => {
  setVersions([{ version, publishedAt: '', prerelease: false, legacy: false }]);
  selectFlashDrive(card(SELECTED_SIZE));
};

const pending = (): { promise: Promise<unknown>; finish: (value: unknown) => void } => {
  let finish = vi.fn<(value: unknown) => void>();
  const promise = new Promise<unknown>((resolve) => {
    finish = vi.fn(resolve);
  });
  return { promise, finish };
};

it('discards a cancelled manifest even after a new attempt starts', () => {
  selectImage();
  const stale = pending();
  vi.mocked(invoke)
    .mockReturnValueOnce(stale.promise)
    .mockResolvedValueOnce(manifest)
    .mockRejectedValueOnce('Card verification failed');
  const first = startFirmwareFlash(version);
  return cancelFirmwareFlash()
    .then(() => {
      expect(sdFlashStore.flash.status).toBe(PipelineStatus.cancelled);
      return startFirmwareFlash(version);
    })
    .then(() => {
      stale.finish(manifest);
      return first;
    })
    .then(() => {
      expect(vi.mocked(invoke).mock.calls.map(([name]) => name)).toEqual([
        'fetch_firmware_manifest',
        'fetch_firmware_manifest',
        'flash_image',
      ]);
      expect(sdFlashStore.flash.status).toBe(PipelineStatus.error);
      expect(sdFlashStore.flash.error).toBe('Card verification failed');
      expect(isPipelineRunning()).toBe(false);
    });
});

it('keeps retry blocked until cancellation reaches the writer', () => {
  selectImage();
  const writer = pending();
  vi.mocked(invoke)
    .mockResolvedValueOnce(manifest)
    .mockReturnValueOnce(writer.promise)
    .mockResolvedValueOnce(null);
  const result = startFirmwareFlash(version);
  return Promise.resolve()
    .then(cancelFirmwareFlash)
    .then(() => startFirmwareFlash(version))
    .then(() => {
      expect(vi.mocked(invoke).mock.calls.map(([name]) => name)).toEqual([
        'fetch_firmware_manifest',
        'flash_image',
        'cancel_flash',
      ]);
      expect(isPipelineRunning()).toBe(true);
      writer.finish(Promise.reject(new Error('Flash cancelled')));
      return result;
    })
    .then(() => {
      expect(sdFlashStore.flash.status).toBe(PipelineStatus.cancelled);
    });
});

it('permits a verified retry after a writer exits without completion', () => {
  selectImage();
  vi.mocked(invoke)
    .mockResolvedValueOnce(manifest)
    .mockRejectedValueOnce('Writer stopped')
    .mockResolvedValueOnce(manifest)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(null);
  return startFirmwareFlash(version)
    .then(() => {
      expect(sdFlashStore.flash.status).toBe(PipelineStatus.error);
      return startFirmwareFlash(version);
    })
    .then(() => {
      expect(sdFlashStore.flash.status).toBe(PipelineStatus.flashed);
      expect(invoke).toHaveBeenLastCalledWith('cleanup_firmware_cache', {
        payload: { keepFileName: 'pi.img.zst' },
      });
    });
});

it('rejects a different firmware version before asking the writer to open a card', () => {
  selectImage();
  vi.mocked(invoke).mockResolvedValueOnce({ ...manifest, version: '1.2.0' });
  return startFirmwareFlash(version).then(() => {
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(sdFlashStore.flash.status).toBe(PipelineStatus.error);
    expect(sdFlashStore.flash.error).toContain('selected release');
  });
});
