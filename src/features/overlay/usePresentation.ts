import type { Accessor } from 'solid-js';

import type { Rect } from '@/features/cockpit/geometry';
import type { OverlayLayout, OverlayWidget } from '@/stores/overlayTypes';

import { presentWidgets } from './presentation';
import { readingBankConnections } from './readingBanks';

/* oxlint-disable id-length -- rectangle coordinates */
const measurementFor = (
  element: HTMLElement,
): { width: number; height: number; obstacles: Rect[]; bounds: Rect } => {
  const rect = element.getBoundingClientRect();
  const cockpit = element.closest('.cockpit');
  const controls = cockpit ? [...cockpit.querySelectorAll('.cockpit-toolbar,.touch-cluster')] : [];
  const insets = cockpit ? getComputedStyle(cockpit) : null;
  const safe = (side: 'paddingLeft' | 'paddingRight' | 'paddingTop' | 'paddingBottom'): number =>
    insets ? Number(insets[side].replace('px', '')) : 0;
  const scene = cockpit && cockpit.getBoundingClientRect();
  const bounds = scene
    ? {
        x: scene.x - rect.x + safe('paddingLeft'),
        y: scene.y - rect.y + safe('paddingTop'),
        width: scene.width - safe('paddingLeft') - safe('paddingRight'),
        height: scene.height - safe('paddingTop') - safe('paddingBottom'),
      }
    : { x: 0, y: 0, width: rect.width, height: rect.height };
  return {
    bounds,
    width: rect.width,
    height: rect.height,
    obstacles: controls.map((control) => {
      const obstacle = control.getBoundingClientRect();
      return {
        x: obstacle.x - rect.x,
        y: obstacle.y - rect.y,
        width: obstacle.width,
        height: obstacle.height,
      };
    }),
  };
};
const observePresentation = (element: HTMLElement, measure: () => void): void => {
  const observer = new ResizeObserver(measure);
  observer.observe(element);
  globalThis.addEventListener('resize', measure);
  globalThis.addEventListener('cockpit-geometry-change', measure);
  measure();
  onCleanup(() => {
    observer.disconnect();
    globalThis.removeEventListener('resize', measure);
    globalThis.removeEventListener('cockpit-geometry-change', measure);
  });
};
/** The editor and camera use the same actual CSS-pixel minimum presentations. */
export const usePresentation = (
  grid: Accessor<HTMLDivElement | undefined>,
  layout: Accessor<OverlayLayout>,
): ((widget: OverlayWidget) => Record<string, string>) => {
  const [measurement, setMeasurement] = createSignal({
    width: 0,
    height: 0,
    obstacles: [] as Rect[],
    bounds: { x: 0, y: 0, width: 0, height: 0 },
  });
  createEffect(() => {
    const element = grid();
    if (!element) {
      return;
    }
    observePresentation(element, () => setMeasurement(measurementFor(element)));
  });
  const placements = createMemo(() =>
    presentWidgets(layout(), measurement().bounds, {
      obstacles: measurement().obstacles,
      reference: { x: 0, y: 0, width: measurement().width, height: measurement().height },
    }),
  );
  const bankConnections = createMemo(() => ({
    below: readingBankConnections(layout().widgets, placements()),
    right: readingBankConnections(layout().widgets, placements(), 'right'),
  }));
  return (widget) => {
    const rect = placements().get(widget.id);
    return rect
      ? {
          '--reading-bank-gap': bankConnections().below.has(widget.id) ? '4px' : '0px',
          '--reading-bank-right': bankConnections().right.has(widget.id) ? '4px' : '0px',
          left: `${rect.x}px`,
          top: `${rect.y}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        }
      : {};
  };
};
/* oxlint-enable id-length */
