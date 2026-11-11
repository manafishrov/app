import { toast } from '@manafishrov/ui/toaster';
import { createStore } from 'solid-js/store';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { setIsInputSuppressed } from '@/stores/inputState';
import { rovStatusStore } from '@/stores/rovStatus';
import { rovTelemetryStore } from '@/stores/rovTelemetry';
import { setDesiredDepth } from '@/tauri/desiredDepth';
import { setDepthHold } from '@/tauri/stabilization';

type DesiredDepthPopupStore = {
  isOpen: boolean;
  draftDepth: string;
  lastSentDepth: number;
  anchorId: string | null;
  pending: boolean;
  error: string | null;
};
const DECIMAL_PRECISION = 1;
const SEND_DELAY_MS = 75;
let pendingSyncTimeout = 0;
let session = 0;
const depthAnchors = new Set<string>();
const registerDesiredDepthAnchor = (id: string): (() => void) => {
  depthAnchors.add(id);
  return (): void => {
    depthAnchors.delete(id);
  };
};
let inFlight: { depth: number; session: number; promise: Promise<void> } | null = null;
const [desiredDepthPopupStore, setDesiredDepthPopupStore] = createStore<DesiredDepthPopupStore>({
  isOpen: false,
  draftDepth: '0.0',
  lastSentDepth: 0,
  anchorId: null,
  pending: false,
  error: null,
});
const formatDepth = (depth: number): string => depth.toFixed(DECIMAL_PRECISION);
const parseDesiredDepthDraft = (): number => {
  const draft = desiredDepthPopupStore.draftDepth.trim();
  if (draft.length === 0) {
    return Number.NaN;
  }
  const value = Number(draft);
  return Number.isFinite(value) && value >= 0
    ? Number(value.toFixed(DECIMAL_PRECISION))
    : Number.NaN;
};
const clearPendingDesiredDepthSync = (): void => {
  clearTimeout(pendingSyncTimeout);
  pendingSyncTimeout = 0;
};

const sendDepth = (depth: number): Promise<void> => {
  const currentSession = session;
  setDesiredDepthPopupStore({ pending: true, error: null });
  const promise = setDesiredDepth(depth)
    .then(() => {
      if (session === currentSession) {
        setDesiredDepthPopupStore('lastSentDepth', depth);
      }
    })
    .catch(() => {
      if (session === currentSession && parseDesiredDepthDraft() === depth) {
        const error = m.cockpit_depth_failed();
        setDesiredDepthPopupStore('error', error);
        if (!desiredDepthPopupStore.isOpen) {
          toast.create({
            id: 'target-depth',
            title: m.cockpit_depth_failed_short(),
            description: error,
            type: 'error',
          });
        }
      }
    })
    .finally(() => {
      inFlight = null;
      if (session === currentSession) {
        setDesiredDepthPopupStore('pending', false);
      }
    });
  inFlight = { depth, session: currentSession, promise };
  return promise;
};

const syncDesiredDepthDraft = (): Promise<void> => {
  const depth = parseDesiredDepthDraft();
  const current = inFlight;
  if (current) {
    return current.promise.then(() => {
      if (parseDesiredDepthDraft() !== current.depth || session !== current.session) {
        return syncDesiredDepthDraft();
      }
      return;
    });
  }
  if (Number.isNaN(depth) || depth === desiredDepthPopupStore.lastSentDepth) {
    return Promise.resolve();
  }
  return sendDepth(depth);
};
const scheduleDesiredDepthSync = (): void => {
  clearPendingDesiredDepthSync();
  pendingSyncTimeout = setTimeout(() => {
    pendingSyncTimeout = 0;
    syncDesiredDepthDraft().catch(logError);
  }, SEND_DELAY_MS);
};
const setDesiredDepthDraft = (value: string): void => {
  setDesiredDepthPopupStore({ draftDepth: value, error: null });
  scheduleDesiredDepthSync();
};
const adjustDesiredDepthDraft = (delta: number): void => {
  const parsed = parseDesiredDepthDraft();
  const current = Number.isNaN(parsed) ? rovTelemetryStore.desiredDepth : parsed;
  const next = Math.max(0, current + delta);
  setDesiredDepthDraft(formatDepth(next));
};
/** Sends the drafted target, even if it matches the one the editor opened on,
 * then engages depth hold at it. Resolves true only if both were confirmed for
 * this editing session, so an older request can neither engage hold nor close a
 * newer editor. */
const holdAtDraftDepth = (): Promise<boolean> => {
  const depth = parseDesiredDepthDraft();
  if (Number.isNaN(depth)) {
    setDesiredDepthPopupStore('error', m.cockpit_depth_hold_invalid());
    return Promise.resolve(false);
  }
  const current = session;
  const isCurrent = (): boolean => session === current;
  clearPendingDesiredDepthSync();
  setDesiredDepthPopupStore({ pending: true, error: null });
  const prior = inFlight ? inFlight.promise : Promise.resolve();
  return prior
    .then(() => (isCurrent() ? setDesiredDepth(depth) : Promise.reject(new Error('stale'))))
    .then(() => {
      if (isCurrent()) {
        setDesiredDepthPopupStore('lastSentDepth', depth);
        return setDepthHold(true);
      }
      throw new Error('stale');
    })
    .then(() => isCurrent())
    .catch(() => {
      if (isCurrent()) {
        setDesiredDepthPopupStore('error', m.cockpit_depth_hold_failed());
      }
      return false;
    })
    .finally(() => {
      if (isCurrent()) {
        setDesiredDepthPopupStore('pending', false);
      }
    });
};
const releaseDepthHold = (): Promise<boolean> => {
  const current = session;
  setDesiredDepthPopupStore('error', null);
  return setDepthHold(false)
    .then(() => session === current)
    .catch(() => {
      if (session === current) {
        setDesiredDepthPopupStore('error', m.cockpit_depth_hold_release_failed());
      }
      return false;
    });
};
/** Opens on the held target, or on the current depth when nothing is held. */
const openDesiredDepthPopup = (
  initialDepth = rovStatusStore.depthHold
    ? rovTelemetryStore.desiredDepth
    : rovTelemetryStore.depth,
  anchorId: string | null = null,
): void => {
  const [firstAnchor] = depthAnchors;
  const resolvedAnchor = anchorId ?? firstAnchor ?? null;
  if (resolvedAnchor === null) {
    return;
  }
  session += 1;
  clearPendingDesiredDepthSync();
  const draftDepth = formatDepth(Math.max(0, initialDepth));
  setDesiredDepthPopupStore({
    isOpen: true,
    draftDepth,
    lastSentDepth: Number(draftDepth),
    anchorId: resolvedAnchor,
    error: null,
    pending: false,
  });
  setIsInputSuppressed(true);
};
const closeDesiredDepthPopup = (): Promise<void> => {
  clearPendingDesiredDepthSync();
  if (desiredDepthPopupStore.isOpen && desiredDepthPopupStore.error !== null) {
    toast.create({
      id: 'target-depth',
      title: m.cockpit_depth_failed_short(),
      description: desiredDepthPopupStore.error,
      type: 'error',
    });
  }
  setDesiredDepthPopupStore('isOpen', false);
  setIsInputSuppressed(false);
  return syncDesiredDepthDraft();
};
export {
  adjustDesiredDepthDraft,
  holdAtDraftDepth,
  releaseDepthHold,
  closeDesiredDepthPopup,
  clearPendingDesiredDepthSync,
  desiredDepthPopupStore,
  openDesiredDepthPopup,
  registerDesiredDepthAnchor,
  parseDesiredDepthDraft,
  scheduleDesiredDepthSync,
  setDesiredDepthDraft,
  syncDesiredDepthDraft,
};
