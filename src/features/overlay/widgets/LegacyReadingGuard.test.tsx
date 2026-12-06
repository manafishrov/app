// @vitest-environment happy-dom
/* oxlint-disable max-statements -- Keep a sample lifecycle and its assertions together. */
import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import {
  receiveCapabilityCatalog,
  receiveCapabilitySamples,
  resetCapabilities,
} from '@/stores/capabilities';
import { setConnectionStatusStore } from '@/stores/connectionStatus';
import catalog from '@/stores/fixtures/capabilityCatalog.json';

import { OverlayPreviewProvider } from '../OverlayPreview';
import { LegacyReadingGuard } from './LegacyReadingGuard';
const host = document.createElement('div');
let cleanup = (): void => {
  host.replaceChildren();
};
vi.mock('@/lib/log', () => ({ logInfo: vi.fn(), logWarn: vi.fn() }));
const STALE_MS = 5000;
const ALL_READINGS = 3;
const REMAINING_STALE = 2;
afterEach(() => {
  cleanup();
  resetCapabilities();
  host.replaceChildren();
  vi.useRealTimers();
});
it('expires retained RPM and attitude while other individually confirmed values stay ready', () => {
  vi.useFakeTimers();
  setConnectionStatusStore({ isConnected: true, delay: null });
  receiveCapabilityCatalog(catalog);
  cleanup = render(
    () => (
      <>
        <LegacyReadingGuard type='thrusterRpm1' label='T1'>
          1200 rpm
        </LegacyReadingGuard>
        <LegacyReadingGuard type='attitudeScientific' label='Attitude'>
          Pitch 0°
        </LegacyReadingGuard>
        <LegacyReadingGuard type='waterTemperature' label='Water'>
          9.2°C
        </LegacyReadingGuard>
      </>
    ),
    host,
  );
  vi.advanceTimersByTime(STALE_MS);
  expect(host.textContent).not.toContain('1200');
  expect(host.textContent).not.toContain('Pitch 0');
  expect(host.textContent).not.toContain('9.2');
  expect(host.querySelectorAll('[data-reading-state="stale"]')).toHaveLength(ALL_READINGS);
  receiveCapabilitySamples({
    version: 1,
    samples: [{ id: 'rov.waterTemperature', value: 1, sequence: 10_000, timestamp: Date.now() }],
  });
  expect(host.textContent).toContain('9.2°C');
  expect(host.querySelectorAll('[data-reading-state="stale"]')).toHaveLength(REMAINING_STALE);
});
it('preserves layout and gallery preview content without live capability availability', () => {
  resetCapabilities();
  cleanup = render(
    () => (
      <OverlayPreviewProvider>
        <LegacyReadingGuard type='attitudeScientific' label='Attitude'>
          Preview attitude
        </LegacyReadingGuard>
      </OverlayPreviewProvider>
    ),
    host,
  );
  expect(host.textContent).toBe('Preview attitude');
});
it('keeps all unchanged diagnostics confirmed by catalog snapshots and recovers after expiry', () => {
  vi.useFakeTimers();
  receiveCapabilityCatalog(catalog);
  cleanup = render(
    () => (
      <LegacyReadingGuard type='thrusterRpm1' label='T1'>
        1200
      </LegacyReadingGuard>
    ),
    host,
  );
  vi.advanceTimersByTime(STALE_MS);
  expect(host.textContent).toContain('Stale');
  receiveCapabilityCatalog(catalog);
  expect(host.textContent).toBe('1200');
});
