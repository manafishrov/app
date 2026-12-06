import type { Accessor } from 'solid-js';

import { isMobile } from '@/lib/platform';

import type { SettingEntry } from './settingEntry';

type RevealRequest = Pick<SettingEntry, 'id' | 'fallback' | 'section'>;
type Timer = ReturnType<typeof setTimeout>;
type Watch = {
  root: HTMLElement;
  request: RevealRequest;
  onFound: (anchor: HTMLElement, exact: boolean) => void;
  observer: MutationObserver;
  timers: { fallback: Timer | null; giveUp: Timer | null };
};

/** Long enough for a page to load its data; a setting that never shows is given up on. */
const ANCHOR_TIMEOUT_MS = 5000;
/** How long a hidden setting's fallback waits in case the setting still shows. */
const FALLBACK_GRACE_MS = 400;
const HIGHLIGHT_MS = 2000;
/** Settings taller than this share of the window scroll to their top instead of their middle. */
const TALL_SHARE = 0.5;

const CONTROL_SELECTOR =
  'input:not([type="hidden"]), select, textarea, button, [role="slider"], [tabindex]';

// Choosing the same setting again reveals it again.
const [revealRequest, setRevealRequest] = createSignal<RevealRequest | null>(null, {
  equals: false,
});

/** Asks the settings page to show this setting once it renders. Set it before navigating. */
export const requestSettingReveal = (entry: RevealRequest): void => {
  setRevealRequest(entry);
};

/* A request that was given up on, or whose page was left, must not fire on a
   later visit. A newer request is left alone. */
const clearRevealRequest = (request: RevealRequest): void => {
  if (untrack(revealRequest) === request) {
    setRevealRequest(null);
  }
};

const findAnchor = (root: HTMLElement, id: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(`[data-setting-id="${id}"]`);

const firstControl = (anchor: HTMLElement): HTMLElement | null =>
  [...anchor.querySelectorAll<HTMLElement>(CONTROL_SELECTOR)].find(
    (element) =>
      element.tabIndex >= 0 &&
      !element.matches(':disabled') &&
      element.closest('[hidden], [aria-hidden="true"], [inert]') === null,
  ) ?? null;

const highlight = (anchor: HTMLElement): void => {
  delete anchor.dataset['searchHighlight'];
  const tall = anchor.getBoundingClientRect().height > globalThis.innerHeight * TALL_SHARE;
  const reduceMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;
  anchor.scrollIntoView({
    block: tall ? 'start' : 'center',
    behavior: reduceMotion ? 'auto' : 'smooth',
  });
  anchor.dataset['searchHighlight'] = '';
  setTimeout(() => {
    delete anchor.dataset['searchHighlight'];
  }, HIGHLIGHT_MS);
};

/**
 * Scrolls the setting into view, highlights it, and focuses its control. A
 * section, or any setting on a phone, where focus would open the keyboard,
 * gets focus itself so screen readers still land on it.
 */
export const revealSettingAnchor = (anchor: HTMLElement, focusControl: boolean): void => {
  highlight(anchor);
  const control = focusControl && !isMobile ? firstControl(anchor) : null;
  if (control) {
    control.focus({ preventScroll: true });
  } else {
    anchor.tabIndex = -1;
    anchor.focus({ preventScroll: true });
  }
};

const stopWatch = (watch: Watch): void => {
  watch.observer.disconnect();
  if (watch.timers.giveUp !== null) {
    clearTimeout(watch.timers.giveUp);
  }
  if (watch.timers.fallback !== null) {
    clearTimeout(watch.timers.fallback);
  }
};

const scanForAnchor = (watch: Watch): void => {
  const anchor = findAnchor(watch.root, watch.request.id);
  if (anchor) {
    stopWatch(watch);
    watch.onFound(anchor, true);
    return;
  }
  const fallbackId = watch.request.fallback;
  if (
    typeof fallbackId === 'string' &&
    watch.timers.fallback === null &&
    findAnchor(watch.root, fallbackId)
  ) {
    watch.timers.fallback = setTimeout(() => {
      const fallback = findAnchor(watch.root, fallbackId);
      if (fallback) {
        stopWatch(watch);
        watch.onFound(fallback, false);
      }
    }, FALLBACK_GRACE_MS);
  }
};

/**
 * Waits for the setting's anchor to render under root, including after the
 * page loads its data. A setting that stays hidden reveals its fallback.
 */
const watchForAnchor = (
  root: HTMLElement,
  request: RevealRequest,
  onFound: Watch['onFound'],
): (() => void) => {
  const watch: Watch = {
    root,
    request,
    onFound,
    observer: new MutationObserver(() => {
      scanForAnchor(watch);
    }),
    timers: { fallback: null, giveUp: null },
  };
  watch.timers.giveUp = setTimeout(() => {
    stopWatch(watch);
    clearRevealRequest(request);
  }, ANCHOR_TIMEOUT_MS);
  watch.observer.observe(root, { childList: true, subtree: true });
  scanForAnchor(watch);
  return () => {
    stopWatch(watch);
  };
};

/** Reveals requested settings inside the settings page element. */
export const useSettingReveal = (root: Accessor<HTMLElement | undefined>): void => {
  createEffect(() => {
    const request = revealRequest();
    const element = root();
    if (request === null || !element) {
      return;
    }
    const stop = watchForAnchor(element, request, (anchor, exact) => {
      setRevealRequest(null);
      // After the route's own scroll-to-top for the new page, which is queued first.
      requestAnimationFrame(() => {
        revealSettingAnchor(anchor, exact && request.section !== true);
      });
    });
    onCleanup(() => {
      stop();
      clearRevealRequest(request);
    });
  });
};
