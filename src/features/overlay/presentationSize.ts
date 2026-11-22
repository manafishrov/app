/* oxlint-disable no-magic-numbers -- physical sizes in pixels */
import type { OverlayWidget } from '@/stores/overlayTypes';

import { isMobile } from '@/lib/platform';
import { widgetSize, type WidgetSizeName } from '@/stores/overlayWidgetSizes';

import { WIDGET_CELL_SIZE, WIDGET_GUTTER } from './widgets/WidgetContent';

const [undef] = [] as undefined[];
/** A 32px button for a mouse and 44px for touch, inside the surface's 1px border. */
const CONTROL_HEIGHT = isMobile ? 46 : 34;
const HALF = 0.5;
export const ANCHORS = {
  topLeft: [0, 0],
  top: [HALF, 0],
  topRight: [1, 0],
  left: [0, HALF],
  center: [HALF, HALF],
  right: [1, HALF],
  bottomLeft: [0, 1],
  bottom: [HALF, 1],
  bottomRight: [1, 1],
} as const;

export const isDiagram = (widget: OverlayWidget): boolean => widget.type.startsWith('attitude');

/** Diagrams follow their cells on the image; on a small image each size keeps
 * this side so its marks still read. */
const DIAGRAM_MINIMUM: Record<WidgetSizeName, number> = { small: 96, medium: 120, large: 160 };

const isToggle = (widget: OverlayWidget): boolean =>
  widget.type === 'autoStabilization' || widget.type === 'depthHold' || widget.type === 'takePhoto';

/** On a mouse the target depth is a reading like its neighbours; touch needs it taller. */
const isPressable = (widget: OverlayWidget): boolean =>
  (widget.type === 'desiredDepth' && isMobile) ||
  (widget.type === 'capability' && widget.options.sourceKind === 'action');

/** A diagram's readable side, and for controls the smallest comfortable hit area. */
export const minimumPresentation = (widget: OverlayWidget): readonly [number, number] => {
  if (isDiagram(widget)) {
    const size = widgetSize(widget);
    const side = DIAGRAM_MINIMUM[size === undef ? 'medium' : size.name];
    return [side, side];
  }
  if (isToggle(widget)) {
    // A square button stays square at its comfortable hit size.
    return [CONTROL_HEIGHT, CONTROL_HEIGHT];
  }
  return [0, isPressable(widget) ? CONTROL_HEIGHT : 0];
};

/** Widgets have one physical size everywhere: exactly their footprint, which each
 * size's content is designed to fit. */
export const presentationSize = (widget: OverlayWidget): { width: number; height: number } => {
  const [minWidth, minHeight] = minimumPresentation(widget);
  return {
    width: Math.max(minWidth, widget.columnSpan * WIDGET_CELL_SIZE - WIDGET_GUTTER),
    height: Math.max(minHeight, widget.rowSpan * WIDGET_CELL_SIZE - WIDGET_GUTTER),
  };
};
/* oxlint-enable no-magic-numbers */
