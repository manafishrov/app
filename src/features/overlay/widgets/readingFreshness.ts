import type { Accessor } from 'solid-js';

import * as m from '@/paraglide/messages';
import { BUILTIN_STALE_AFTER_MS, usesBuiltinFreshness } from '@/stores/builtinFreshness';
import { capabilityStore, type ReadingDescriptor, type ReadingSample } from '@/stores/capabilities';
import { isCapabilityAvailable } from '@/stores/capabilityAvailability';

const SECOND_MS = 1000;
const MINUTE_SECONDS = 60;
const HOUR_SECONDS = 3600;
export type ReadingState = 'ready' | 'stale' | 'failed' | 'empty' | 'unavailable';

export const readingAgeMs = (sample: ReadingSample, receivedAt: number, now: number): number =>
  (sample.ageMs ?? 0) + Math.max(0, now - receivedAt);

export const readingAgeLabel = (ageMs: number): string => {
  const seconds = Math.floor(ageMs / SECOND_MS);
  if (seconds < 1) {
    return m.capability_just_now();
  }
  if (seconds < MINUTE_SECONDS) {
    return m.capability_age_seconds({ seconds });
  }
  if (seconds < HOUR_SECONDS) {
    return m.capability_age_minutes({ minutes: Math.floor(seconds / MINUTE_SECONDS) });
  }
  return m.capability_age_hours({ hours: Math.floor(seconds / HOUR_SECONDS) });
};

export const readingState = (
  descriptor: ReadingDescriptor | undefined,
  sample: ReadingSample | undefined,
  ageMs: number,
): ReadingState => {
  const customAction =
    descriptor &&
    capabilityStore.catalog.customActions.find((item) => item.id === descriptor.customActionId);
  if (customAction && customAction.status === 'error') {
    return 'failed';
  }
  if (!isCapabilityAvailable(descriptor) || (sample && sample.value === null)) {
    return 'unavailable';
  }
  if (!sample) {
    return 'empty';
  }
  return descriptor &&
    ageMs >=
      (descriptor.staleAfterMs ??
        (usesBuiltinFreshness(descriptor) ? BUILTIN_STALE_AFTER_MS : Number.POSITIVE_INFINITY))
    ? 'stale'
    : 'ready';
};

export const readingStateLabel = (state: ReadingState): string => {
  switch (state) {
    case 'stale': {
      return m.capability_stale();
    }
    case 'failed': {
      return m.capability_failed();
    }
    case 'empty': {
      return m.capability_no_data();
    }
    case 'ready': {
      return '';
    }
    case 'unavailable': {
      return m.capability_unavailable();
    }
    default: {
      return m.capability_unavailable();
    }
  }
};

/** Short enough for a one-line reading; the full state stays in the accessible name. */
export const compactStateLabel = (state: ReadingState): string => {
  if (state === 'unavailable') {
    return m.overlay_state_unavailable_short();
  }
  if (state === 'empty') {
    return m.overlay_state_empty_short();
  }
  if (state === 'failed') {
    return m.overlay_state_failed_short();
  }
  return readingStateLabel(state);
};

const scheduleFreshness = (expiresIn: number | null, update: () => void): (() => void) => {
  const interval = setInterval(update, SECOND_MS);
  const timeout = expiresIn === null ? null : setTimeout(update, Math.ceil(expiresIn));
  return (): void => {
    clearInterval(interval);
    if (timeout !== null) {
      clearTimeout(timeout);
    }
  };
};

const readingTimeout = (descriptor: ReadingDescriptor | undefined): number | null =>
  usesBuiltinFreshness(descriptor)
    ? BUILTIN_STALE_AFTER_MS
    : ((descriptor ?? {}).staleAfterMs ?? null);

const sampleAgeMs = (
  descriptor: ReadingDescriptor | undefined,
  sample: ReadingSample,
  now: number,
): number => {
  const received = capabilityStore.receivedAt[sample.id] ?? now;
  return usesBuiltinFreshness(descriptor)
    ? Math.max(0, now - (capabilityStore.builtinConfirmedAt[sample.id] ?? received))
    : readingAgeMs(sample, received, now);
};

export const useReadingFreshness = (
  descriptor: Accessor<ReadingDescriptor | undefined>,
  sample: Accessor<ReadingSample | undefined>,
  preview: Accessor<boolean>,
): { age: Accessor<string>; state: Accessor<ReadingState> } => {
  const [now, setNow] = createSignal(performance.now());
  const update = (): void => {
    setNow(performance.now());
  };
  createEffect(() => {
    const current = sample();
    if (!current || current.value === null || preview()) {
      return;
    }
    update();
    const timeout = readingTimeout(descriptor());
    const elapsed = sampleAgeMs(descriptor(), current, performance.now());
    const expiresIn = timeout === null ? null : Math.max(0, timeout - elapsed);
    onCleanup(scheduleFreshness(expiresIn, update));
  });
  const ageMs = (): number => {
    const current = sample();
    if (!current) {
      return 0;
    }
    return sampleAgeMs(descriptor(), current, now());
  };
  return {
    age: (): string => {
      const current = sample();
      return current && current.value !== null && !preview() ? readingAgeLabel(ageMs()) : '';
    },
    state: (): ReadingState => readingState(descriptor(), sample(), ageMs()),
  };
};
