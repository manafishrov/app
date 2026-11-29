// @vitest-environment happy-dom
/* oxlint-disable max-statements -- Keep command failure/retry sequences together. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import {
  clearPendingDesiredDepthSync,
  closeDesiredDepthPopup,
  desiredDepthPopupStore,
  openDesiredDepthPopup,
  setDesiredDepthDraft,
  syncDesiredDepthDraft,
} from './desiredDepthPopup';
const mocks = vi.hoisted(() => ({
  send: vi.fn<(depth: number) => Promise<void>>(),
  toast: vi.fn(),
}));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));
vi.mock('@/tauri/desiredDepth', () => ({ setDesiredDepth: mocks.send }));
vi.mock('@manafishrov/ui/toaster', () => ({ toast: { create: mocks.toast } }));
const INITIAL = 10;
const RETRY_ATTEMPT = 2;
const FIRST = 11;
const LATEST = 12;
const SYNC_WAIT_MS = 100;
beforeEach(() => {
  mocks.send.mockReset().mockResolvedValue();
  mocks.toast.mockClear();
  openDesiredDepthPopup(INITIAL, 'test-widget');
});
afterEach(() => {
  clearPendingDesiredDepthSync();
  return closeDesiredDepthPopup();
});
const draft = (depth: number): void => {
  setDesiredDepthDraft(String(depth));
  clearPendingDesiredDepthSync();
};

it.each(['', '   '])('does not command zero while the draft is incomplete (%j)', (value) => {
  vi.useFakeTimers();
  setDesiredDepthDraft(value);
  return vi
    .advanceTimersByTimeAsync(SYNC_WAIT_MS)
    .then(() => {
      expect(mocks.send).not.toHaveBeenCalled();
      return closeDesiredDepthPopup();
    })
    .then(() => {
      expect(mocks.send).not.toHaveBeenCalled();
      expect(desiredDepthPopupStore.lastSentDepth).toBe(INITIAL);
      openDesiredDepthPopup(INITIAL, 'test-widget');
      setDesiredDepthDraft('0');
      return vi.advanceTimersByTimeAsync(SYNC_WAIT_MS);
    })
    .then(() => {
      expect(mocks.send).toHaveBeenCalledExactlyOnceWith(0);
      expect(desiredDepthPopupStore.lastSentDepth).toBe(0);
    })
    .finally(() => {
      vi.useRealTimers();
    });
});

it('reports rejection and retries the same value without marking it successful early', () => {
  mocks.send.mockRejectedValueOnce(new Error('control unavailable'));
  draft(FIRST);
  return syncDesiredDepthDraft()
    .then(() => {
      expect(desiredDepthPopupStore.lastSentDepth).toBe(INITIAL);
      expect(desiredDepthPopupStore.error).toContain('retry');
      expect(mocks.toast).not.toHaveBeenCalled();
      return syncDesiredDepthDraft();
    })
    .then(() => {
      expect(mocks.send).toHaveBeenNthCalledWith(RETRY_ATTEMPT, FIRST);
      expect(desiredDepthPopupStore.lastSentDepth).toBe(FIRST);
      expect(desiredDepthPopupStore.error).toBeNull();
    });
});

it('serializes changed drafts and ignores failure of an older draft', () => {
  let rejectFirst: (error: Error) => void = vi.fn();
  mocks.send.mockImplementationOnce(
    () =>
      new Promise<void>((_resolve, reject) => {
        rejectFirst = reject;
      }),
  );
  draft(FIRST);
  const first = syncDesiredDepthDraft();
  draft(LATEST);
  const latest = syncDesiredDepthDraft();
  expect(mocks.send).toHaveBeenCalledOnce();
  rejectFirst(new Error('old request failed'));
  return Promise.all([first, latest]).then(() => {
    expect(mocks.send.mock.calls.map(([depth]) => depth)).toEqual([FIRST, LATEST]);
    expect(desiredDepthPopupStore.lastSentDepth).toBe(LATEST);
    expect(desiredDepthPopupStore.error).toBeNull();
    expect(mocks.toast).not.toHaveBeenCalled();
  });
});

it('does not let an older editor response replace the new editor confirmation marker', () => {
  let resolveFirst: () => void = vi.fn();
  mocks.send.mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        resolveFirst = resolve;
      }),
  );
  draft(FIRST);
  const first = syncDesiredDepthDraft();
  openDesiredDepthPopup(INITIAL, 'test-widget');
  resolveFirst();
  return first.then(() => {
    expect(desiredDepthPopupStore.lastSentDepth).toBe(INITIAL);
  });
});

it('notifies a failure that arrives after the editor closes', () => {
  let reject: (error: Error) => void = vi.fn();
  mocks.send.mockImplementationOnce(
    () =>
      new Promise<void>((_resolve, fail) => {
        reject = fail;
      }),
  );
  draft(FIRST);
  const sending = syncDesiredDepthDraft();
  const closing = closeDesiredDepthPopup();
  reject(new Error('connection lost'));
  return Promise.all([sending, closing])
    .then(() => {
      expect(mocks.toast).toHaveBeenCalledOnce();
      expect(desiredDepthPopupStore.lastSentDepth).toBe(INITIAL);
      return syncDesiredDepthDraft();
    })
    .then(() => {
      expect(desiredDepthPopupStore.lastSentDepth).toBe(FIRST);
    });
});
