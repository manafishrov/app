/* oxlint-disable unicorn/no-array-sort -- sort only fresh local arrays; support older native WebViews */
import type { Accessor } from 'solid-js';

import { intersects, placeRect, type Rect } from './geometry';

const GAP = 4;
const HALF = 0.5;
const TARGETS =
  '.overlay-cell,[data-camera-frame],.cockpit-toolbar,.touch-cluster,.camera-feedback';
const CHANGES = '.overlay-grid,.overlay-cell,.touch-controls';
/* oxlint-disable id-length -- conventional rectangle coordinates */
const rectOf = (element: Element, origin: DOMRect): Rect => {
  const rect = element.getBoundingClientRect();
  return { x: rect.x - origin.x, y: rect.y - origin.y, width: rect.width, height: rect.height };
};
const writeRect = (element: HTMLElement, rect: Rect): void => {
  Object.assign(element.style, { left: `${rect.x}px`, top: `${rect.y}px` });
};
// Resolve CSS env() as lengths as well as the older Android WebView bridge values.
const safeBounds = (root: HTMLElement, origin: DOMRect): Rect => {
  const styles = getComputedStyle(root);
  const left = Math.max(GAP, Number(styles.paddingLeft.replace('px', '')));
  const right = Math.max(GAP, Number(styles.paddingRight.replace('px', '')));
  const top = Math.max(GAP, Number(styles.paddingTop.replace('px', '')));
  const bottom = Math.max(GAP, Number(styles.paddingBottom.replace('px', '')));
  return {
    x: left,
    y: top,
    width: origin.width - left - right,
    height: origin.height - top - bottom,
  };
};

/** The recovery message takes the centre first; instruments then move around it. */
const placeFeedback = (feedback: HTMLElement, bounds: Rect, occupied: Rect[]): void => {
  feedback.style.width = 'max-content';
  feedback.style.maxWidth = `${bounds.width}px`;
  const { width, height } = feedback.getBoundingClientRect();
  const rect = placeRect(
    {
      x: bounds.x + (bounds.width - width) * HALF,
      y: bounds.y + (bounds.height - height) * HALF,
      width,
      height,
    },
    bounds,
    occupied,
  );
  const moved = feedback.style.left !== `${rect.x}px` || feedback.style.top !== `${rect.y}px`;
  writeRect(feedback, rect);
  feedback.dataset['spaceConstrained'] = String(occupied.some((other) => intersects(rect, other)));
  if (moved) {
    globalThis.dispatchEvent(new Event('cockpit-geometry-change'));
  }
};

// oxlint-disable-next-line max-statements -- collect actual geometry and place existing surfaces
const measureScene = (root: HTMLElement): void => {
  if (root.querySelector('.touch-pad[data-dragging]')) {
    return;
  }
  const origin = root.getBoundingClientRect();
  const bounds = safeBounds(root, origin);
  const occupied = [...root.querySelectorAll('.cockpit-toolbar,.touch-cluster')].map((element) =>
    rectOf(element, origin),
  );
  const feedback = root.querySelector<HTMLElement>('.camera-feedback');
  if (feedback) {
    placeFeedback(feedback, bounds, occupied);
  }
};
const changesGeometry = (records: MutationRecord[], selector = CHANGES): boolean =>
  records.some((record) =>
    [...record.addedNodes, ...record.removedNodes].some(
      (node) =>
        node instanceof Element &&
        (node.matches(selector) || node.querySelector(selector) !== null),
    ),
  );

const observeGeometry = (root: HTMLElement, schedule: () => void): ResizeObserver =>
  new ResizeObserver((entries) => {
    if (
      entries.some(
        (entry) =>
          entry.target === root || entry.target.matches('[data-camera-frame],.touch-cluster'),
      )
    ) {
      globalThis.dispatchEvent(new Event('cockpit-geometry-change'));
    }
    schedule();
  });

/** Observe geometry and feature visibility, never telemetry text or values. */
// oxlint-disable-next-line max-statements -- observer setup and its paired cleanup
const trackScene = (root: HTMLElement): (() => void) => {
  let pending = 0;
  const schedule = (): void => {
    if (!pending) {
      pending = requestAnimationFrame(() => {
        pending = 0;
        measureScene(root);
      });
    }
  };
  const resize = observeGeometry(root, schedule);
  const observe = (): void => {
    globalThis.dispatchEvent(new Event('cockpit-geometry-change'));
    resize.disconnect();
    resize.observe(root);
    for (const element of root.querySelectorAll(TARGETS)) {
      resize.observe(element);
    }
    schedule();
  };
  const mutation = new MutationObserver((records) => {
    if (changesGeometry(records)) {
      observe();
    } else if (changesGeometry(records, '.camera-feedback')) {
      const feedback = root.querySelector('.camera-feedback');
      if (feedback) {
        resize.observe(feedback);
      }
      schedule();
    }
  });
  const onResize = (): void => {
    globalThis.dispatchEvent(new Event('cockpit-geometry-change'));
    schedule();
  };
  const insets = new MutationObserver(onResize);
  insets.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
  mutation.observe(root, { childList: true, subtree: true });
  globalThis.addEventListener('resize', onResize);
  globalThis.addEventListener('cockpit-control-release', schedule);
  observe();
  return () => {
    cancelAnimationFrame(pending);
    resize.disconnect();
    mutation.disconnect();
    insets.disconnect();
    globalThis.removeEventListener('resize', onResize);
    globalThis.removeEventListener('cockpit-control-release', schedule);
  };
};
export const useSceneGeometry = (cockpit: Accessor<HTMLElement | undefined>): void => {
  createEffect(() => {
    const root = cockpit();
    if (root) {
      onCleanup(trackScene(root));
    }
  });
};
