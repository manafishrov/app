import type { ReadingDescriptor } from '@/stores/capabilityTypes';

// Firmware samples at 60 Hz (status at 0.5 s), but publishes only changes.
// Confirm unchanged built-ins using catalog.get every 2 s; allow two missed polls.
export const BUILTIN_SNAPSHOT_PERIOD_MS = 2000;
export const BUILTIN_STALE_AFTER_MS = 5000;
const SNAPSHOT_READINGS = new Set([
  'rov.pitch',
  'rov.roll',
  'rov.yaw',
  'rov.desiredPitch',
  'rov.desiredRoll',
  'rov.desiredYaw',
  'rov.waterTemperature',
  'rov.electronicsTemperature',
  'rov.thrusterRpms',
  'rov.thrusterSignalQualities',
  'rov.workIndicatorPercentage',
  'rov.currentDraw',
  'rov.thrusterProtocolError',
  'rov.depth',
  'rov.desiredDepth',
  'rov.batteryPercentage',
  'rov.autoStabilization',
  'rov.depthHold',
  'rov.health',
  'rov.thrusterControlReady',
  'rov.thrusterProtocolState',
  'rov.deviceInfo',
  'rov.piUndervoltage',
  'rov.escFirmwareUpdate',
]);
export const usesBuiltinFreshness = (reading: ReadingDescriptor | undefined): boolean =>
  Boolean(
    reading &&
    reading.customActionId === null &&
    (reading.staleAfterMs ?? null) === null &&
    SNAPSHOT_READINGS.has(reading.id),
  );
