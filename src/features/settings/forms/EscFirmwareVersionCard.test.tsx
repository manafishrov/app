// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import * as m from '@/paraglide/messages';
import { setEscChoice, setEscScan, type EscScan } from '@/stores/escScan';
import { applyRovStatusFields, type EscFirmwareUpdate } from '@/stores/rovStatus';

import { escRows } from './escBoards';
import { EscFirmwareVersionCard } from './EscFirmwareVersionCard';

const { flashEscFirmware, flashEscs, scanEscs } = vi.hoisted(() => ({
  flashEscFirmware: vi.fn(() => Promise.resolve()),
  flashEscs: vi.fn(() => Promise.resolve()),
  scanEscs: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/tauri', () => ({ flashEscFirmware, flashEscs, scanEscs }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

const failure: EscFirmwareUpdate = {
  active: false,
  stage: 'failed',
  progress: 10,
  currentEsc: 2,
  targetVersion: '2.22.0',
  error: 'ESC 2 failed because writing flash failed',
  recoveryRequired: true,
};

const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

beforeEach(() => {
  document.body.append(host);
  applyRovStatusFields({ escFirmwareUpdate: failure });
  dispose = render(() => <EscFirmwareVersionCard />, host);
});

afterEach(() => {
  vi.clearAllMocks();
  dispose();
  setEscScan(null);
  host.remove();
});

const flashButton = (): HTMLButtonElement => {
  const button = host.querySelector('button');
  if (!button) {
    throw new Error('Missing ESC flash button');
  }
  return button;
};

it('shows the failed ESC and lets the operator retry recovery', () => {
  expect(host.textContent).toContain(failure.error);
  expect(host.textContent).toContain(m.general_rov_settings_esc_firmware_status_recovery());
  expect(flashButton().disabled).toBe(false);
  expect(flashButton().textContent).toContain(m.general_rov_settings_esc_firmware_retry_button());
});

it('hides recovery guidance while programming and prevents a second flash', () => {
  applyRovStatusFields({
    escFirmwareUpdate: { ...failure, active: true, stage: 'programming', error: null },
  });
  expect(flashButton().disabled).toBe(true);
  expect(host.textContent).not.toContain(m.general_rov_settings_esc_firmware_status_recovery());
  expect(host.textContent).not.toContain(failure.error);
});

it('explains the pause at 10% while the Pico probes all ESC slots', () => {
  applyRovStatusFields({
    escFirmwareUpdate: {
      ...failure,
      active: true,
      stage: 'uploading',
      currentEsc: null,
      error: null,
    },
  });
  expect(host.textContent).toContain(m.general_rov_settings_esc_firmware_status_scanning());
  expect(flashButton().disabled).toBe(true);
});

const idle: EscFirmwareUpdate = {
  ...failure,
  stage: 'idle',
  progress: 0,
  currentEsc: null,
  error: null,
  recoveryRequired: false,
  canScan: true,
};
const am60 = {
  id: 'am32/AM60',
  board: 'AM60',
  name: 'Skystars AM60 V2',
  tested: true,
  layout: 'am32:27648',
};
const ESCS_PER_BOARD = 4;
const scan: EscScan = {
  version: '3.0.0',
  images: [am60],
  escs: Array.from({ length: 8 }, (_unused, index) => ({
    esc: index + 1,
    engine: 'am32',
    layout: am60.layout,
    chosenByHand: false,
    interrupted: false,
    ...(index < ESCS_PER_BOARD
      ? { state: 'detected', board: 'AM60', image: am60.id }
      : { state: 'notDetected', board: null, image: null }),
  })),
};
const buttonNamed = (name: string): HTMLButtonElement => {
  const button = [...document.querySelectorAll('button')].find((each) => each.textContent === name);
  if (!button) {
    throw new Error(`Missing button ${name}`);
  }
  return button;
};

it('checks the ESCs first when the ROV can tell boards apart', () => {
  applyRovStatusFields({ escFirmwareUpdate: idle });
  expect(host.querySelectorAll('button')).toHaveLength(1);
  buttonNamed(m.general_rov_settings_esc_firmware_check_button()).click();
  expect(scanEscs).toHaveBeenCalledOnce();

  applyRovStatusFields({ escFirmwareUpdate: { ...idle, active: true, stage: 'preflight' } });
  expect(host.textContent).toContain(m.general_rov_settings_esc_firmware_status_scanning());
  expect(buttonNamed(m.general_rov_settings_esc_firmware_check_button()).disabled).toBe(true);
});

const flashSelected = m.general_rov_settings_esc_firmware_flash_selected_button({
  count: ESCS_PER_BOARD,
});
const confirmButton = (): HTMLButtonElement => {
  const buttons = document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button');
  const button = [...buttons].find((each) => each.textContent === flashSelected);
  if (!button) {
    throw new Error('Missing confirmation');
  }
  return button;
};

it('shows a row for each board, with a menu only for the one that is not detected', () => {
  applyRovStatusFields({ escFirmwareUpdate: idle });
  setEscScan(scan);
  expect(host.textContent).toContain('ESC 1–4 · Skystars AM60 V2');
  expect(host.textContent).toContain('ESC 5–8 · Not detected');
  expect(host.querySelectorAll('input[role="combobox"]')).toHaveLength(1);
});

it('separates a row into single ESCs', () => {
  applyRovStatusFields({ escFirmwareUpdate: idle });
  setEscScan(scan);
  buttonNamed(m.general_rov_settings_esc_firmware_choose_separately()).click();
  expect(host.textContent).toContain('ESC 1 · Skystars AM60 V2');
  expect(host.textContent).toContain('ESC 5–8 · Not detected');
  expect(host.querySelectorAll('li')).toHaveLength(ESCS_PER_BOARD + 1);
});

it('flashes only the selected boards after a confirmation', () => {
  applyRovStatusFields({ escFirmwareUpdate: idle });
  setEscScan(scan);
  buttonNamed(flashSelected).click();
  expect(flashEscs).not.toHaveBeenCalled();
  return vi.waitFor(confirmButton).then((button) => {
    button.click();
    expect(flashEscFirmware).not.toHaveBeenCalled();
    expect(flashEscs).toHaveBeenCalledWith({
      images: [am60.id, am60.id, am60.id, am60.id, null, null, null, null],
      reported: ['AM60', 'AM60', 'AM60', 'AM60', null, null, null, null],
      chosenByHand: [],
    });
    return vi.waitFor(() => {
      expect(host.textContent).not.toContain('Skystars AM60 V2');
    });
  });
});

it('asks to check the name on the board before flashing what the operator chose', () => {
  applyRovStatusFields({ escFirmwareUpdate: idle });
  setEscScan({ ...scan, escs: scan.escs.slice(ESCS_PER_BOARD) });
  const [row] = escRows({ ...scan, escs: scan.escs.slice(ESCS_PER_BOARD) }, {});
  setEscChoice(row ? row.key : '', { image: am60.id, selected: true });
  buttonNamed(flashSelected).click();
  return vi.waitFor(confirmButton).then((button) => {
    expect(button.disabled).toBe(true);
    const box = document.querySelector<HTMLInputElement>('[role="alertdialog"] input');
    if (box) {
      box.click();
    }
    return vi.waitFor(() => {
      expect(confirmButton().disabled).toBe(false);
    });
  });
});
