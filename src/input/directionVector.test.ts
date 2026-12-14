import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

import type { DirectionVector } from '@/stores/directionVector';

import {
  computeDirectionVector,
  createDirectionVectorLoop,
  DIRECTION_VECTOR_SEND_INTERVAL_MS,
  MAX_SENDS_IN_FLIGHT,
  type DirectionVectorConfig,
} from '@/input/directionVector';
import { createTouchAxes, TouchAxis } from '@/input/touch';

const INTERVALS_TO_ADVANCE = 3;
const INITIAL_SEND_COUNT = 1;
// The ROV app neutralises input older than this (src-tauri/src/websocket/client.rs).
const ROV_STALE_INPUT_TIMEOUT_MS = 200;
// A reply held up by a busy Android UI thread.
const SLOW_REPLY_MS = 250;
const SLOW_REPLY_RUN_MS = 2000;
const TOUCH_DEFLECTION = 0.5;
const resolverNotInitialized = (): never => {
  throw new Error('Promise resolver was not initialized');
};

const createDeferred = (): { promise: Promise<void>; resolve: () => void } => {
  let resolvePromise: () => void = resolverNotInitialized;
  const promise = new Promise<void>((resolve) => {
    resolvePromise = resolve;
  });
  return { promise, resolve: resolvePromise };
};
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

describe('createDirectionVectorLoop', () => {
  it('publishes input on a fixed timer instead of render frames', () => {
    const send = vi.fn<(vector: DirectionVector) => Promise<void>>().mockResolvedValue();
    const deactivate = vi.fn<() => Promise<void>>().mockResolvedValue();
    const cleanup = createDirectionVectorLoop(
      config,
      { pressedKeys: new Set() },
      { deactivate, send },
    );

    expect(send).toHaveBeenCalledTimes(1);
    return vi
      .advanceTimersByTimeAsync(DIRECTION_VECTOR_SEND_INTERVAL_MS)
      .then(() => vi.advanceTimersByTimeAsync(DIRECTION_VECTOR_SEND_INTERVAL_MS))
      .then(() => vi.advanceTimersByTimeAsync(DIRECTION_VECTOR_SEND_INTERVAL_MS))
      .then(() => {
        expect(send).toHaveBeenCalledTimes(INITIAL_SEND_COUNT + INTERVALS_TO_ADVANCE);
        cleanup();
        expect(deactivate).toHaveBeenCalledOnce();
      });
  });

  it('stops publishing after cleanup', () => {
    const send = vi.fn<(vector: DirectionVector) => Promise<void>>().mockResolvedValue();
    const deactivate = vi.fn<() => Promise<void>>().mockResolvedValue();
    const cleanup = createDirectionVectorLoop(
      config,
      { pressedKeys: new Set() },
      { deactivate, send },
    );
    cleanup();
    const callCount = send.mock.calls.length;

    vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS * INTERVALS_TO_ADVANCE);

    expect(send).toHaveBeenCalledTimes(callCount);
  });
});

type SendMock = Mock<(vector: DirectionVector) => Promise<void>>;

// Each send stays pending until the test resolves its reply.
const createPendingSend = (): {
  send: SendMock;
  replies: (() => void)[];
  resolveOldest: () => void;
} => {
  const replies: (() => void)[] = [];
  const send: SendMock = vi.fn<(vector: DirectionVector) => Promise<void>>((): Promise<void> => {
    const reply = createDeferred();
    replies.push(reply.resolve);
    return reply.promise;
  });
  const resolveOldest = (): void => {
    const reply = replies.shift();
    if (reply) {
      reply();
    }
  };
  return { send, replies, resolveOldest };
};

const startLoop = (send: SendMock, pressedKeys = new Set<string>()): (() => void) =>
  createDirectionVectorLoop(
    boundConfig,
    { pressedKeys },
    { deactivate: vi.fn<() => Promise<void>>().mockResolvedValue(), send },
  );

const lastSentSurge = (send: SendMock): number => {
  const { lastCall } = send.mock;
  if (!lastCall) {
    throw new Error('No direction vector was sent');
  }
  return lastCall[0][0];
};

describe('pending direction vector transport', () => {
  it('keeps sending while earlier replies are still pending', () => {
    const { send } = createPendingSend();
    const cleanup = startLoop(send);
    vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS * INTERVALS_TO_ADVANCE);
    expect(send).toHaveBeenCalledTimes(INITIAL_SEND_COUNT + INTERVALS_TO_ADVANCE);
    cleanup();
  });

  it('sends current input once a reply frees a slot at the in-flight cap', () => {
    const { send, resolveOldest } = createPendingSend();
    const pressedKeys = new Set<string>();
    const cleanup = startLoop(send, pressedKeys);

    vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS * MAX_SENDS_IN_FLIGHT);
    pressedKeys.add('KeyW');
    vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS * INTERVALS_TO_ADVANCE);
    expect(send).toHaveBeenCalledTimes(MAX_SENDS_IN_FLIGHT);
    resolveOldest();

    return vi.advanceTimersByTimeAsync(0).then(() => {
      expect(send).toHaveBeenCalledTimes(MAX_SENDS_IN_FLIGHT + 1);
      expect(lastSentSurge(send)).toBe(1);
      cleanup();
    });
  });

  it('samples a release that happened after the last queued tick', () => {
    const { send, resolveOldest } = createPendingSend();
    const pressedKeys = new Set(['KeyW']);
    const cleanup = startLoop(send, pressedKeys);
    vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS * (MAX_SENDS_IN_FLIGHT + 1));
    pressedKeys.clear();
    resolveOldest();

    return vi.advanceTimersByTimeAsync(0).then(() => {
      expect(lastSentSurge(send)).toBe(0);
      cleanup();
    });
  });
});

describe('slow direction vector replies', () => {
  it('sends nothing for missed ticks after the loop stops', () => {
    const { send, replies } = createPendingSend();
    const cleanup = startLoop(send, new Set(['KeyW']));

    vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS * (MAX_SENDS_IN_FLIGHT + 1));
    cleanup();
    for (const reply of replies) {
      reply();
    }

    return vi.advanceTimersByTimeAsync(0).then(() => {
      expect(send).toHaveBeenCalledTimes(MAX_SENDS_IN_FLIGHT);
    });
  });

  it('publishes at the send rate when replies lag past the stale-input timeout', () => {
    const sentAt: number[] = [];
    const send = vi.fn<(vector: DirectionVector) => Promise<void>>((): Promise<void> => {
      sentAt.push(Date.now());
      return new Promise((resolve) => {
        setTimeout(resolve, SLOW_REPLY_MS);
      });
    });
    const cleanup = startLoop(send);

    return vi.advanceTimersByTimeAsync(SLOW_REPLY_RUN_MS).then(() => {
      cleanup();
      const gaps = sentAt.slice(1).map((time, index) => time - (sentAt[index] ?? time));
      expect(Math.max(...gaps)).toBeLessThan(ROV_STALE_INPUT_TIMEOUT_MS);
    });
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
