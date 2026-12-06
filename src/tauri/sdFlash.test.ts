import { invoke } from '@tauri-apps/api/core';
import { beforeEach, expect, it, vi } from 'vitest';

import { sdFlashStore, setSdFlashState, type FlashDrive } from '@/stores/sdFlash';

import { isSelectedFlashDrive, refreshFlashDrives, selectFlashDrive } from './sdFlash';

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
