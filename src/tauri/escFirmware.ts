import { setEscScan, type EscScan, type EscSelection } from '@/stores/escScan';
import { createListener, invokeCommand } from '@/tauri/core';

const EVENT = 'esc_scan';

/** Flashes every ESC, on ROV firmware that cannot scan. */
export const flashEscFirmware = (): Promise<void> => invokeCommand<undefined>('flash_esc_firmware');

export const flashEscs = (selection: EscSelection): Promise<void> =>
  invokeCommand<undefined>('flash_escs', { payload: selection });

export const scanEscs = (): Promise<void> => invokeCommand<undefined>('scan_escs');

export const setupEscScanListener = (): Promise<() => void> =>
  createListener<EscScan>(EVENT, setEscScan);
