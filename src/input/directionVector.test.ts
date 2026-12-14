import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  computeDirectionVector,
  createDirectionVectorLoop,
  DIRECTION_VECTOR_SEND_INTERVAL_MS,
  type DirectionVectorTransport,
  type DirectionVectorConfig,
} from '@/input/directionVector';
import { createTouchAxes, TouchAxis } from '@/input/touch';

const TOUCH_DEFLECTION = 0.5;
const STALE_MS = 200;
const config: DirectionVectorConfig = {
  selectedGamepadId: null,
  gamepad: {},
  keyboard: {
    surgeForward: null,
    surgeBackward: null,
    swayRight: null,
    swayLeft: null,
    heaveUp: null,
    heaveDown: null,
    pitchUp: null,
    pitchDown: null,
    yawRight: null,
    yawLeft: null,
    rollLeft: null,
    rollRight: null,
    action1Positive: null,
    action1Negative: null,
    action2Positive: null,
    action2Negative: null,
    autoStabilization: null,
    depthHold: null,
    desiredDepthEntry: null,
    desiredDepthIncrease: null,
    desiredDepthDecrease: null,
    record: null,
    objectDetection: null,
    takePhoto: null,
  },
};

const boundConfig: DirectionVectorConfig = {
  ...config,
  keyboard: {
    ...config.keyboard,
    surgeForward: { key: 'KeyW', minValue: 0, maxValue: 1 },
  },
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

// oxlint-disable-next-line max-statements -- one lost-reply sequence through saturation and release
it('shares a deadline across pending sends and passes a release through a full queue', () => {
  const keys = new Set(['KeyW']);
  const start = Date.now();
  const pending = new Promise<void>(() => {
    // No IPC replies.
  });
  const send = vi.fn<DirectionVectorTransport['send']>(() => pending);
  const deactivate = vi.fn<DirectionVectorTransport['deactivate']>().mockResolvedValue();
  const cleanup = createDirectionVectorLoop(
    boundConfig,
    { pressedKeys: keys },
    { send, deactivate },
  );

  vi.advanceTimersByTime(STALE_MS);
  const outstanding = send.mock.calls.length;
  expect(outstanding).toBeGreaterThan(1);
  expect(send.mock.calls.every(([vector, since]) => vector[0] === 1 && since === start)).toBe(true);
  vi.advanceTimersByTime(STALE_MS);
  expect(send).toHaveBeenCalledTimes(outstanding);
  keys.clear();
  vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS);
  expect(send).toHaveBeenLastCalledWith([0, 0, 0, 0, 0, 0, 0, 0], start);
  cleanup();
  expect(deactivate).toHaveBeenCalledOnce();
});

it('samples changes during slow replies and renews only after a reply', () => {
  const lag = 120;
  const start = Date.now();
  const axes = createTouchAxes();
  const send = vi.fn<DirectionVectorTransport['send']>(
    () =>
      new Promise((resolve) => {
        setTimeout(resolve, lag);
      }),
  );
  const cleanup = createDirectionVectorLoop(
    boundConfig,
    { pressedKeys: new Set(), touchAxes: axes },
    { send, deactivate: () => Promise.resolve() },
  );
  axes[TouchAxis.surge] = TOUCH_DEFLECTION;
  vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS);
  expect(send).toHaveBeenLastCalledWith(axes, start);
  return vi
    .advanceTimersByTimeAsync(STALE_MS)
    .then(() => {
      const last = send.mock.lastCall;
      expect(last && last[1]).toBeGreaterThanOrEqual(start + lag);
      cleanup();
      send.mockClear();
      return vi.advanceTimersByTimeAsync(STALE_MS);
    })
    .then(() => {
      expect(send).not.toHaveBeenCalled();
    });
});

describe('touch input', () => {
  it('adds on-screen controls to the bound inputs and clamps the sum', () => {
    const touchAxes = createTouchAxes();
    touchAxes[TouchAxis.surge] = TOUCH_DEFLECTION;
    touchAxes[TouchAxis.yaw] = -TOUCH_DEFLECTION;

    expect(computeDirectionVector(boundConfig, new Set(), touchAxes)).toEqual([
      TOUCH_DEFLECTION,
      0,
      0,
      0,
      -TOUCH_DEFLECTION,
      0,
      0,
      0,
    ]);
    expect(computeDirectionVector(boundConfig, new Set(['KeyW']), touchAxes)[TouchAxis.surge]).toBe(
      1,
    );
  });
});
