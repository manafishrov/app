// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import { receiveCapabilityCatalog, resetCapabilities } from '@/stores/capabilities';
import { setConnectionStatusStore } from '@/stores/connectionStatus';
import catalog from '@/stores/fixtures/capabilityCatalog.json';

import { DepthIndicator } from './DepthIndicator';

vi.mock('@/lib/log', () => ({ logInfo: vi.fn(), logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/tauri/gamepad', () => ({ playConfirmHaptic: vi.fn() }));
const host = document.createElement('div');
let cleanup = (): void => {
  host.replaceChildren();
};
afterEach(() => {
  cleanup();
  resetCapabilities();
  host.replaceChildren();
  vi.useRealTimers();
});

it('shows depth as a one-line reading with nothing to press', () => {
  setConnectionStatusStore({ isConnected: true, delay: null });
  receiveCapabilityCatalog(catalog);
  cleanup = render(() => <DepthIndicator target={false} />, host);

  expect(host.textContent).toContain('Depth');
  expect(host.querySelector('button')).toBeNull();
});

it('opens the depth hold editor from the target reading', () => {
  setConnectionStatusStore({ isConnected: true, delay: null });
  receiveCapabilityCatalog(catalog);
  cleanup = render(() => <DepthIndicator target />, host);

  const button = host.querySelector('button');
  expect(host.textContent).toContain('Target');
  expect(button).not.toBeNull();
  expect(button && button.disabled).toBe(false);
});
