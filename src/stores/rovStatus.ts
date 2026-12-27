import { batch } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';

type SystemHealth = {
  imuHealthy: boolean;
  pressureSensorHealthy: boolean;
  mcuHealthy: boolean;
};

type EscFirmwareVersions = [
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
  string | null,
];

type DeviceInfo = {
  mcuFirmwareVersion: string;
  mcuFirmwareVersionStatus: 'querying' | 'reported' | 'notReported';
  escFirmwareVersions: EscFirmwareVersions;
  escFirmwareVersionStatus: 'discovering' | 'reported' | 'notReported';
};

type EscFirmwareUpdate = {
  active: boolean;
  stage:
    | 'idle'
    | 'preflight'
    | 'uploading'
    | 'programming'
    | 'awaitingTelemetry'
    | 'succeeded'
    | 'unconfirmed'
    | 'versionMismatch'
    | 'failed';
  progress: number;
  currentEsc: number | null;
  targetVersion: string | null;
  error: string | null;
  recoveryRequired: boolean;
  /** Older ROV firmware cannot tell which board an ESC is, and flashes them all. */
  canScan?: boolean | undefined;
};

// A transaction is still talking to the ESCs or waiting for their telemetry.
const isEscFirmwareUpdateRunning = (update: Pick<EscFirmwareUpdate, 'active' | 'stage'>): boolean =>
  update.active || update.stage === 'awaitingTelemetry';

// The Pi sets its recovery journal before programming, including on a normal update.
const needsEscRecovery = (
  update: Pick<EscFirmwareUpdate, 'active' | 'recoveryRequired'>,
): boolean => update.recoveryRequired && !update.active;

/* Recovery also blocks other motor changes. Flashing is the only way out of
   it, so the flash actions check only for a running update. */
const isEscFirmwareUpdatePending = (
  update: Pick<EscFirmwareUpdate, 'active' | 'recoveryRequired' | 'stage'>,
): boolean => isEscFirmwareUpdateRunning(update) || update.recoveryRequired;

type RovStatus = {
  autoStabilization: boolean;
  depthHold: boolean;
  batteryPercentage: number | null;
  currentDraw: number | null;
  piUndervoltage: boolean;
  thrusterControlReady: boolean;
  thrusterProtocolState: 'disconnected' | 'synchronizing' | 'applying' | 'ready' | 'failed';
  thrusterProtocolError: string | null;
  health: SystemHealth;
  deviceInfo: DeviceInfo;
  escFirmwareUpdate: EscFirmwareUpdate;
};

const defaultDeviceInfo: DeviceInfo = {
  mcuFirmwareVersion: '',
  mcuFirmwareVersionStatus: 'querying',
  escFirmwareVersions: [null, null, null, null, null, null, null, null],
  escFirmwareVersionStatus: 'discovering',
};

const defaultEscFirmwareUpdate: EscFirmwareUpdate = {
  active: false,
  stage: 'idle',
  progress: 0,
  currentEsc: null,
  targetVersion: null,
  error: null,
  recoveryRequired: false,
};

const [rovStatusStore, setRovStatusStoreInternal] = createStore<RovStatus>({
  autoStabilization: false,
  depthHold: false,
  batteryPercentage: null,
  currentDraw: null,
  piUndervoltage: false,
  thrusterControlReady: false,
  thrusterProtocolState: 'disconnected',
  thrusterProtocolError: null,
  deviceInfo: defaultDeviceInfo,
  escFirmwareUpdate: defaultEscFirmwareUpdate,
  health: {
    imuHealthy: false,
    pressureSensorHealthy: false,
    mcuHealthy: false,
  },
});

type StatusField = keyof RovStatus;

/* Fields the ROV has sent on this connection. Until then the store holds
   placeholder defaults, which must not be shown as real faults. */
const [receivedStatusFields, setReceivedStatusFields] = createStore<
  Partial<Record<StatusField, true>>
>({});

const markReceived = (fields: object): void => {
  setReceivedStatusFields(Object.fromEntries(Object.keys(fields).map((field) => [field, true])));
};

const setRovStatusStore = (value: RovStatus): void => {
  batch(() => {
    setRovStatusStoreInternal(reconcile(value));
    markReceived(value);
  });
};

const applyRovStatusFields = (fields: Partial<RovStatus>): void => {
  batch(() => {
    setRovStatusStoreInternal(fields);
    markReceived(fields);
  });
};

const hasReceivedStatus = (fields: readonly StatusField[]): boolean =>
  fields.every((field) => receivedStatusFields[field] === true);

const resetReceivedStatus = (): void => {
  setReceivedStatusFields(reconcile({}));
};

const setAutoStabilizationOptimistic = (value: boolean): void => {
  setRovStatusStoreInternal('autoStabilization', value);
};

const setDepthHoldOptimistic = (value: boolean): void => {
  setRovStatusStoreInternal('depthHold', value);
};

export {
  rovStatusStore,
  applyRovStatusFields,
  hasReceivedStatus,
  resetReceivedStatus,
  isEscFirmwareUpdatePending,
  isEscFirmwareUpdateRunning,
  needsEscRecovery,
  setAutoStabilizationOptimistic,
  setDepthHoldOptimistic,
  setRovStatusStore,
  type DeviceInfo,
  type EscFirmwareVersions,
  type EscFirmwareUpdate,
  type RovStatus,
  type StatusField,
  type SystemHealth,
};
