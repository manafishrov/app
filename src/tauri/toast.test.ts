import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  listen: vi.fn(),
  createToast: vi.fn(),
}));
vi.mock('@tauri-apps/api/event', () => ({ listen: mocks.listen }));
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@manafishrov/ui/toaster', () => ({ toast: { create: mocks.createToast } }));
vi.mock('@/stores/config', () => ({ configStore: {} }));
vi.mock('@/tauri/gamepad', () => ({ playConfirmHaptic: vi.fn() }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

import { setupToastListener } from '@/tauri/toast';

type ToastEvent = { payload: Record<string, unknown> };
const [undef] = [] as undefined[];
let receiveToast: (event: ToastEvent) => void = () => 0;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listen.mockImplementation((_event: string, listener: typeof receiveToast) => {
    receiveToast = listener;
    return Promise.resolve(vi.fn());
  });
});

it('clears the progress description and action when a toast finishes', () =>
  setupToastListener().then(() => {
    receiveToast({
      payload: {
        identifier: 'flash-esc-firmware',
        variant: 'loading',
        content: {
          messageKey: 'toasts_esc_flash_in_progress',
          messageArgs: { percent: 50 },
          description: 'Writing and verifying ESC 4 of 8.',
        },
        action: { messageType: 'cancelThrusterTest' },
      },
    });
    receiveToast({
      payload: {
        identifier: 'flash-esc-firmware',
        variant: 'success',
        content: { messageKey: 'toasts_esc_flash_success' },
      },
    });

    const calls: unknown[][] = mocks.createToast.mock.calls;
    const [, [finished] = []] = calls;
    /* The toaster merges updates into the toast with the same id, so the keys
       must be present and undefined to remove what the progress toast showed. */
    expect(finished).toHaveProperty('description', undef);
    expect(finished).toHaveProperty('action', undef);
    expect(finished).toMatchObject({ id: 'flash-esc-firmware', type: 'success' });
  }));

const THREE_ESC_PROBE_MS = 22_000;
const NORMAL_TIMEOUT_MS = 15_000;
const ESC_TIMEOUT_MS = 45_000;

it('keeps the ESC scan visible through empty slots and cancels its timer on success', () => {
  vi.useFakeTimers();
  return setupToastListener()
    .then((cleanup) => {
      const identifier = 'flash-esc-firmware';
      receiveToast({
        payload: {
          identifier,
          variant: 'loading',
          content: { messageKey: 'toasts_esc_flash_in_progress', messageArgs: { percent: 10 } },
        },
      });
      vi.advanceTimersByTime(THREE_ESC_PROBE_MS);
      expect(mocks.createToast).toHaveBeenCalledTimes(1);
      receiveToast({
        payload: {
          identifier,
          variant: 'success',
          content: { messageKey: 'toasts_esc_flash_success' },
        },
      });
      mocks.createToast.mockClear();
      vi.advanceTimersByTime(ESC_TIMEOUT_MS);
      expect(mocks.createToast).not.toHaveBeenCalled();
      cleanup();
    })
    .finally(() => {
      vi.useRealTimers();
    });
});

it.each([
  ['flash-esc-firmware', ESC_TIMEOUT_MS],
  ['other-operation', NORMAL_TIMEOUT_MS],
] as const)('still times out a stalled %s toast', (identifier, delay) => {
  vi.useFakeTimers();
  return setupToastListener()
    .then((cleanup) => {
      receiveToast({
        payload: { identifier, variant: 'loading', content: { messageKey: 'loading' } },
      });
      vi.advanceTimersByTime(delay);
      expect(mocks.createToast).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: identifier, type: 'error' }),
      );
      cleanup();
    })
    .finally(() => {
      vi.useRealTimers();
    });
});
