// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import * as m from '@/paraglide/messages';
import { applyRovStatusFields, type EscFirmwareUpdate } from '@/stores/rovStatus';

import { EscFirmwareVersionCard } from './EscFirmwareVersionCard';

vi.mock('@/tauri', () => ({ flashEscFirmware: vi.fn() }));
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
  applyRovStatusFields({ escFirmwareUpdate: failure });
  dispose = render(() => <EscFirmwareVersionCard />, host);
});

afterEach(() => {
  dispose();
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
