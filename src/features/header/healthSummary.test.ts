import { expect, it } from 'vitest';

import { rovStatusStore } from '@/stores/rovStatus';

import { getHealthSummary } from './healthSummary';

it('distinguishes expired and failed health from initial loading while the control link stays up', () => {
  expect(getHealthSummary(true, 'empty', rovStatusStore)).toBe('checking');
  expect(getHealthSummary(true, 'stale', rovStatusStore)).toBe('stale');
  expect(getHealthSummary(true, 'failed', rovStatusStore)).toBe('unavailable');
  expect(getHealthSummary(true, 'unavailable', rovStatusStore)).toBe('unavailable');
  expect(getHealthSummary(false, 'stale', rovStatusStore)).toBe('offline');
});
