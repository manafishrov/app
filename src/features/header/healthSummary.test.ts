import { expect, it } from 'vitest';

import { rovStatusStore } from '@/stores/rovStatus';

import { combineHealthStates, getHealthSummary } from './healthSummary';

it('distinguishes expired and failed health from initial loading while the control link stays up', () => {
  expect(getHealthSummary(true, 'empty', rovStatusStore)).toBe('checking');
  expect(getHealthSummary(true, 'stale', rovStatusStore)).toBe('stale');
  expect(getHealthSummary(true, 'failed', rovStatusStore)).toBe('unavailable');
  expect(getHealthSummary(true, 'unavailable', rovStatusStore)).toBe('unavailable');
  expect(getHealthSummary(false, 'stale', rovStatusStore)).toBe('offline');
});

it('waits for every health field before showing fault defaults as real', () => {
  expect(combineHealthStates(true, ['ready', 'ready'], false)).toBe('empty');
  expect(combineHealthStates(true, ['ready', 'ready'], true)).toBe('ready');
});

it('reports unavailable health instead of waiting forever for a missing field', () => {
  expect(combineHealthStates(true, ['ready', 'unavailable'], false)).toBe('unavailable');
  expect(combineHealthStates(true, ['ready', 'stale'], false)).toBe('stale');
});

it('keeps checking until the capability catalogue has arrived', () => {
  expect(combineHealthStates(false, ['unavailable', 'unavailable'], false)).toBe('empty');
});
