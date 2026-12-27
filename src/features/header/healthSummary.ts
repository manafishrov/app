import type { ReadingState } from '@/features/overlay/widgets/readingFreshness';

import { needsEscRecovery, type RovStatus } from '@/stores/rovStatus';

import { getMcuHealth } from './mcuHealth';

export type HealthSummary =
  | 'offline'
  | 'checking'
  | 'stale'
  | 'unavailable'
  | 'attention'
  | 'healthy';

export const getHealthSummary = (
  connected: boolean,
  healthState: ReadingState,
  status: RovStatus,
): HealthSummary => {
  if (!connected) {
    return 'offline';
  }
  if (healthState === 'stale') {
    return 'stale';
  }
  if (healthState === 'failed' || healthState === 'unavailable') {
    return 'unavailable';
  }
  if (healthState === 'empty') {
    return 'checking';
  }
  return !status.health.imuHealthy ||
    !status.health.pressureSensorHealthy ||
    getMcuHealth(status) !== 'ready' ||
    status.piUndervoltage ||
    needsEscRecovery(status.escFirmwareUpdate)
    ? 'attention'
    : 'healthy';
};

/** One state for the health readings together; problems outrank waiting for fields. */
export const combineHealthStates = (
  catalogLoaded: boolean,
  states: ReadingState[],
  allReceived: boolean,
): ReadingState => {
  // Before the catalogue arrives every reading looks undeclared, not missing.
  if (!catalogLoaded) {
    return 'empty';
  }
  if (states.includes('stale')) {
    return 'stale';
  }
  const problem = states.find((state) => state === 'failed' || state === 'unavailable');
  if (problem) {
    return problem;
  }
  // Until every field arrives, the store holds defaults that would read as faults.
  return allReceived ? (states.find((state) => state !== 'ready') ?? 'ready') : 'empty';
};
