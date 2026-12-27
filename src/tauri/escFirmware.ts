import { setEscScan, type EscScan, type EscSelection } from '@/stores/escScan';
import { createListener, invokeCommand } from '@/tauri/core';

const EVENT = 'esc_scan';

/** Without a selection, ROV firmware that cannot scan flashes every ESC. */
export const flashEscFirmware = (selection: EscSelection | null = null): Promise<void> =>
  invokeCommand<undefined>('flash_esc_firmware', { payload: selection });

export const scanEscs = (): Promise<void> => invokeCommand<undefined>('scan_escs');

export const setupEscScanListener = (): Promise<() => void> =>
  createListener<EscScan>(EVENT, setEscScan);
