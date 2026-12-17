/* oxlint-disable no-magic-numbers -- explicit stream sequence and reading fixtures */
import { beforeEach, expect, it, vi } from 'vitest';

import type { ReadingSample } from '@/stores/capabilityTypes';

import {
  capabilityStore,
  receiveCapabilityCatalog,
  receiveCapabilitySamples,
  resetCapabilities,
} from '@/stores/capabilities';
import firmwareCatalog from '@/stores/fixtures/capabilityCatalog.json';
import { hasReceivedStatus, rovStatusStore } from '@/stores/rovStatus';
import { rovTelemetryStore } from '@/stores/rovTelemetry';

vi.mock('@/lib/log', () => ({ logInfo: vi.fn(), logWarn: vi.fn() }));
const reading = {
  id: 'water.wet',
  name: 'Water detected',
  valueType: 'boolean',
  customActionId: 'water',
};
const catalog = {
  version: 1,
  readings: [
    reading,
    { id: 'rov.depth', name: 'Depth', valueType: 'number', customActionId: null },
  ],
  actions: [],
  customActions: [],
};
const sample = (sequence: number, value: boolean): ReadingSample => ({
  id: 'water.wet',
  sequence,
  value,
  timestamp: sequence,
});
beforeEach(resetCapabilities);

it('projects built-in and custom-action readings from the same snapshot and update stream', () => {
  receiveCapabilityCatalog({
    ...catalog,
    samples: [sample(1, false), { id: 'rov.depth', value: 12, sequence: 1, timestamp: 1 }],
  });
  expect(rovTelemetryStore.depth).toBe(12);
  expect(capabilityStore.samples['water.wet'] && capabilityStore.samples['water.wet'].value).toBe(
    false,
  );
  receiveCapabilitySamples({
    version: 1,
    samples: [sample(2, true), { id: 'rov.depth', value: 13, sequence: 2, timestamp: 2 }],
  });
  expect(rovTelemetryStore.depth).toBe(13);
  expect(capabilityStore.samples['water.wet'] && capabilityStore.samples['water.wet'].value).toBe(
    true,
  );
});

it('preserves repeated identical events while dropping duplicates and older samples', () => {
  receiveCapabilityCatalog(catalog);
  receiveCapabilitySamples({ version: 1, samples: [sample(1, true), sample(2, true)] });
  expect(
    capabilityStore.samples['water.wet'] && capabilityStore.samples['water.wet'].sequence,
  ).toBe(2);
  receiveCapabilitySamples({ version: 1, samples: [sample(1, false), sample(2, false)] });
  expect(capabilityStore.samples['water.wet'] && capabilityStore.samples['water.wet'].value).toBe(
    true,
  );
});

it('rejects mismatched values and unsupported protocol versions', () => {
  receiveCapabilityCatalog(catalog);
  receiveCapabilitySamples({ version: 1, samples: [{ ...sample(1, true), value: 'yes' }] });
  expect(capabilityStore.samples['water.wet']).toBeUndefined();
  expect(() => {
    receiveCapabilityCatalog({ ...catalog, version: 2 });
  }).toThrow('Invalid ROV capability catalogue');
});

it('clears samples and capabilities on disconnect and accepts a restarted sequence', () => {
  receiveCapabilityCatalog({ ...catalog, samples: [sample(2, true)] });
  resetCapabilities();
  expect(capabilityStore.connected).toBe(false);
  expect(capabilityStore.samples).toEqual({});
  receiveCapabilityCatalog({ ...catalog, samples: [sample(1, false)] });
  expect(capabilityStore.samples['water.wet'] && capabilityStore.samples['water.wet'].value).toBe(
    false,
  );
});

it('removes samples when a custom action is removed', () => {
  receiveCapabilityCatalog({ ...catalog, samples: [sample(1, true)] });
  receiveCapabilityCatalog({ ...catalog, readings: [] });
  expect(capabilityStore.samples).toEqual({});
});

it('accepts unavailable readings without confusing them with false or zero', () => {
  receiveCapabilityCatalog({ ...catalog, samples: [{ ...sample(1, true), value: null }] });
  expect(
    capabilityStore.samples['water.wet'] && capabilityStore.samples['water.wet'].value,
  ).toBeNull();
});

it('projects every high-frequency built-in sample without delaying attitude instruments', () => {
  receiveCapabilityCatalog({
    ...catalog,
    readings: [{ id: 'rov.pitch', name: 'Pitch', valueType: 'number', customActionId: null }],
  });
  for (let frame = 1; frame <= 60; frame += 1) {
    receiveCapabilitySamples({
      version: 1,
      samples: [{ id: 'rov.pitch', value: frame, sequence: frame, timestamp: frame }],
    });
    expect(rovTelemetryStore.pitch).toBe(frame);
  }
});

it('accepts the real firmware catalogue and projects its structured builtin samples', () => {
  receiveCapabilityCatalog(firmwareCatalog);
  expect(capabilityStore.catalog.customActions).toHaveLength(3);
  expect(capabilityStore.catalog.actions.some((action) => action.id === 'rov.direction')).toBe(
    true,
  );
  for (const readingSample of firmwareCatalog.samples) {
    const received = capabilityStore.samples[readingSample.id];
    expect(received && received.value).toEqual(readingSample.value);
  }
  const health = firmwareCatalog.samples.find((readingSample) => readingSample.id === 'rov.health');
  expect(rovStatusStore.health).toEqual(health && health.value);
});

it('drops the old sample if an updated custom action changes a reading type', () => {
  receiveCapabilityCatalog({ ...catalog, samples: [sample(1, true)] });
  receiveCapabilityCatalog({ ...catalog, readings: [{ ...reading, valueType: 'number' }] });
  expect(capabilityStore.samples['water.wet']).toBeUndefined();
});

it('validates later samples against the replacement catalogue', () => {
  receiveCapabilityCatalog(catalog);
  receiveCapabilityCatalog({ ...catalog, readings: [{ ...reading, valueType: 'number' }] });
  receiveCapabilitySamples({ version: 1, samples: [sample(1, true)] });
  expect(capabilityStore.samples['water.wet']).toBeUndefined();
  receiveCapabilitySamples({ version: 1, samples: [{ ...sample(2, true), value: 3 }] });
  expect(capabilityStore.samples['water.wet'] && capabilityStore.samples['water.wet'].value).toBe(
    3,
  );
  receiveCapabilityCatalog({ ...catalog, readings: [] });
  receiveCapabilitySamples({ version: 1, samples: [{ ...sample(3, true), value: 4 }] });
  expect(capabilityStore.samples).toEqual({});
});

it('keeps one malformed status field without blocking the other status readings', () => {
  receiveCapabilityCatalog(firmwareCatalog);
  const health = { ...rovStatusStore.health };
  const battery = rovStatusStore.batteryPercentage ?? 0;
  receiveCapabilitySamples({
    version: 1,
    samples: [
      { id: 'rov.pitch', value: 42, sequence: 100, timestamp: 100 },
      { id: 'rov.batteryPercentage', value: battery + 1, sequence: 100, timestamp: 100 },
      { id: 'rov.health', value: { imuHealthy: 'yes' }, sequence: 100, timestamp: 100 },
    ],
  });
  expect(rovTelemetryStore.pitch).toBe(42);
  expect(rovStatusStore.batteryPercentage).toBe(battery + 1);
  expect(rovStatusStore.health).toEqual(health);
});

it('reports status as received only after the ROV sent it on this connection', () => {
  expect(hasReceivedStatus(['health', 'thrusterProtocolState'])).toBe(false);
  receiveCapabilityCatalog(firmwareCatalog);
  expect(hasReceivedStatus(['health', 'thrusterProtocolState'])).toBe(true);
  resetCapabilities();
  expect(hasReceivedStatus(['health'])).toBe(false);
});

it('does not count a malformed status field as received', () => {
  receiveCapabilityCatalog({
    ...firmwareCatalog,
    samples: [{ id: 'rov.health', value: { imuHealthy: 'yes' }, sequence: 1, timestamp: 1 }],
  });
  expect(hasReceivedStatus(['health'])).toBe(false);
});

it('applies a healthy report after an initial fault', () => {
  receiveCapabilityCatalog(firmwareCatalog);
  receiveCapabilitySamples({
    version: 1,
    samples: [
      {
        id: 'rov.health',
        value: { imuHealthy: true, pressureSensorHealthy: false, mcuHealthy: true },
        sequence: 200,
        timestamp: 200,
      },
    ],
  });
  expect(rovStatusStore.health).toEqual({
    imuHealthy: true,
    pressureSensorHealthy: false,
    mcuHealthy: true,
  });
});

it('projects an unavailable built-in reading as null', () => {
  receiveCapabilityCatalog(firmwareCatalog);
  receiveCapabilitySamples({
    version: 1,
    samples: [{ id: 'rov.currentDraw', value: 2.5, sequence: 101, timestamp: 101 }],
  });
  expect(rovStatusStore.currentDraw).toBe(2.5);
  receiveCapabilitySamples({
    version: 1,
    samples: [{ id: 'rov.currentDraw', value: null, sequence: 102, timestamp: 102 }],
  });
  expect(rovStatusStore.currentDraw).toBeNull();
});

it('keeps missing battery telemetry distinct from a measured zero', () => {
  receiveCapabilityCatalog(firmwareCatalog);
  for (const [sequence, value] of [
    [100, null],
    [101, 0],
  ] as const) {
    receiveCapabilitySamples({
      version: 1,
      samples: [{ id: 'rov.batteryPercentage', value, sequence, timestamp: sequence }],
    });
    expect(rovStatusStore.batteryPercentage).toBe(value);
  }
});
