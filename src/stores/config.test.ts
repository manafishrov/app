/* oxlint-disable max-statements, oxc/no-async-await -- Keep deferred write sequences and their assertions together. */
import { invoke } from '@tauri-apps/api/core';
import { unwrap } from 'solid-js/store';
import { beforeEach, expect, it, vi } from 'vitest';

import { configStore, defaultConfig, setConfig, setConfigStore } from '@/stores/config';
import { setConfig as setConfigFromTauri } from '@/tauri/config';

const mocks = vi.hoisted(() => ({ createToast: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@manafishrov/ui/toaster', () => ({ toast: { create: mocks.createToast } }));
vi.mock('@/lib/log', () => ({ logError: vi.fn(), logWarn: vi.fn() }));

const invokeMock = vi.mocked(invoke);
const initial = structuredClone(unwrap(defaultConfig));
const noop: () => void = () => Number.NaN;
const deferred = (): {
  promise: Promise<null>;
  resolve: (value: null) => void;
  reject: (reason: Error) => void;
} => {
  let resolve: (value: null) => void = noop;
  let reject: (reason: Error) => void = noop;
  const promise = new Promise<null>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
};

beforeEach(() => {
  invokeMock.mockReset();
  mocks.createToast.mockReset();
  setConfigStore(structuredClone(initial));
});

it('keeps a later overlay edit when the pending layout switch fails', async () => {
  const first = deferred();
  const second = deferred();
  invokeMock.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
  const switched = { ...structuredClone(unwrap(configStore.overlay)), activeLayoutId: 'default' };
  const switching = setConfig({ overlay: switched });
  const edited = structuredClone(unwrap(configStore.overlay));
  const layout = edited.layouts.find((candidate) => candidate.id === 'default');
  if (!layout) {
    throw new Error('Full preset is missing');
  }
  layout.name = 'Dive layout';
  const editing = setConfig({ overlay: edited });
  const concurrentCalls = invokeMock.mock.calls.length;
  const optimistic = structuredClone(unwrap(configStore.overlay));
  // Under the old implementation B could complete before A failed.
  second.resolve(null);
  await Promise.resolve();
  const failure = new Error('disk full');
  first.reject(failure);
  const results = await Promise.allSettled([switching, editing]);

  expect(results).toMatchObject([{ status: 'rejected', reason: failure }, { status: 'fulfilled' }]);
  expect(configStore.overlay).toEqual(edited);
  expect(optimistic).toEqual(edited);
  expect(concurrentCalls).toBe(1);
  expect(invokeMock.mock.lastCall).toEqual([
    'set_config',
    { payload: { ...initial, overlay: edited } },
  ]);
  expect(mocks.createToast).toHaveBeenCalledOnce();
});

it('shares ordering across both config entry points and excludes a failed unrelated patch', async () => {
  const first = deferred();
  invokeMock.mockReturnValueOnce(first.promise).mockResolvedValue(null);
  const saving = setConfig({ videoDirectory: '/failed' });
  const editing = setConfigFromTauri({ automaticBitrate: false });
  const concurrentCalls = invokeMock.mock.calls.length;
  first.reject(new Error('disk full'));
  await Promise.allSettled([saving, editing]);

  expect(configStore.videoDirectory).toBe(initial.videoDirectory);
  expect(configStore.automaticBitrate).toBe(false);
  expect(concurrentCalls).toBe(1);
  expect(invokeMock.mock.lastCall).toEqual([
    'set_config',
    { payload: { ...initial, automaticBitrate: false } },
  ]);
});

it('restores the last successful write if the next write fails, then accepts another save', async () => {
  const first = deferred();
  const second = deferred();
  invokeMock
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockResolvedValue(null);
  const saving = setConfig({ videoDirectory: '/saved' });
  const editing = setConfig({ videoDirectory: '/failed', automaticBitrate: false });
  first.resolve(null);
  await saving;
  second.reject(new Error('disk full'));
  await Promise.allSettled([editing]);
  expect(configStore.videoDirectory).toBe('/saved');
  expect(configStore.automaticBitrate).toBe(initial.automaticBitrate);

  await setConfig({ automaticBitrate: false });
  expect(configStore.videoDirectory).toBe('/saved');
  expect(configStore.automaticBitrate).toBe(false);
});

it('preserves immediate nested edits and owns queued values independently of caller mutation', async () => {
  const first = deferred();
  invokeMock.mockReturnValueOnce(first.promise).mockResolvedValue(null);
  const saving = setConfig({ videoDirectory: '/saved' });
  const editing = setConfig({ detection: { ...configStore.detection, showLabels: false } });
  const patch = { detection: { ...configStore.detection, showTrackIds: true } };
  const latest = setConfig(patch);
  const optimistic = structuredClone(unwrap(configStore.detection));
  patch.detection.showLabels = true;
  const concurrentCalls = invokeMock.mock.calls.length;
  first.resolve(null);
  await Promise.all([saving, editing, latest]);

  expect(optimistic).toMatchObject({ showLabels: false, showTrackIds: true });
  expect(configStore.detection).toEqual(optimistic);
  expect(concurrentCalls).toBe(1);
  expect(invokeMock.mock.lastCall).toEqual([
    'set_config',
    { payload: { ...initial, videoDirectory: '/saved', detection: optimistic } },
  ]);
});
