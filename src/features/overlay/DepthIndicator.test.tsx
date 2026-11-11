// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import { receiveCapabilityCatalog, resetCapabilities } from '@/stores/capabilities';
import { setConnectionStatusStore } from '@/stores/connectionStatus';
import catalog from '@/stores/fixtures/capabilityCatalog.json';

import { DepthIndicator } from './DepthIndicator';

vi.mock('@/lib/log', () => ({ logWarn: vi.fn(), logError: vi.fn() }));
vi.mock('@/tauri/gamepad', () => ({ playConfirmHaptic: vi.fn() }));
const STALE_MS = 5000;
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

const renderStaleDepth = (): void => {
  vi.useFakeTimers();
  setConnectionStatusStore({ isConnected: true, delay: null });
  receiveCapabilityCatalog(catalog);
  cleanup = render(() => <DepthIndicator target={false} />, host);
  vi.advanceTimersByTime(STALE_MS);
};

it('keeps depth hold reachable while the depth reading is stale', () => {
  renderStaleDepth();
  expect(host.querySelector('.depth-instrument[data-reading-state="stale"]')).not.toBeNull();
  const button = host.querySelector('button');
  if (!button) {
    throw new Error('Depth hold trigger missing');
  }
  expect(button.disabled).toBe(false);
  // Neither reading is current, so neither value nor hold state is claimed.
  expect(button.getAttribute('aria-label')).toBe('Depth Stale, Hold N/A. Edit depth hold');
});
