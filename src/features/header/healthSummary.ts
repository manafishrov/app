import type { ReadingState } from '@/features/overlay/widgets/readingFreshness';
import type { RovStatus } from '@/stores/rovStatus';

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
    status.escFirmwareUpdate.recoveryRequired
    ? 'attention'
    : 'healthy';
};
