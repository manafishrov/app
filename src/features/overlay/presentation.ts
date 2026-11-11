/* oxlint-disable no-magic-numbers, id-length, unicorn/no-array-sort -- physical sizes and rectangle geometry; sort fresh arrays for older native WebViews */
import type { OverlayLayout, OverlayWidget } from '@/stores/overlayTypes';

import { EDGE_INSET, inset, intersects, placeRect, type Rect } from '@/features/cockpit/geometry';
import { isMobile } from '@/lib/platform';
import { getWidgetSizes, SINGLE_LINE_ROWS } from '@/stores/overlayWidgetSizes';

import { WIDGET_CELL_SIZE, WIDGET_GUTTER } from './widgets/WidgetContent';

const [undef] = [] as undefined[];
/** A 32px button for a mouse and 44px for touch, inside the surface's 1px border. */
const CONTROL_HEIGHT = isMobile ? 46 : 34;
const HALF = 0.5;
const ANCHORS = {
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

const isDiagram = (widget: OverlayWidget): boolean =>
  widget.type === 'attitudeScientific' || widget.type === 'attitudeClassic';

/** The smallest readable size, and for controls the smallest comfortable hit area. */
// oxlint-disable-next-line max-statements -- finite supported widget families
export const minimumPresentation = (widget: OverlayWidget): readonly [number, number] => {
  if (widget.type === 'autoStabilization' || widget.type === 'depthHold') {
    return [128, CONTROL_HEIGHT];
  }
  // The depth bank keeps room for its edit affordance beside the value.
  if (widget.type === 'desiredDepth') {
    return [116, 46];
  }
  // Depth carries the hero reading and the depth hold line beneath it.
  if (widget.type === 'currentDepth') {
    return [116, 64];
  }
  if (widget.type === 'batteryLevel') {
    return [116, 24];
  }
  if (isDiagram(widget)) {
    return [112, 112];
  }
  if (widget.type.startsWith('thrusterRpm')) {
    return [80, 20];
  }
  if (widget.type === 'capability') {
    const [base] = getWidgetSizes(widget);
    const width = base ? base.columns * WIDGET_CELL_SIZE - WIDGET_GUTTER : 100;
    const height = base ? base.rows * WIDGET_CELL_SIZE - WIDGET_GUTTER : 24;
    return widget.options.sourceKind === 'action'
      ? [Math.max(112, width), Math.max(46, height)]
      : [width, Math.max(24, height)];
  }
  return [100, 24];
};

/** Widgets have one physical size everywhere: the saved footprint at reference
 * scale, never below the readable minimum, which a saved enlargement multiplies. */
export const presentationSize = (widget: OverlayWidget): { width: number; height: number } => {
  const [minWidth, minHeight] = minimumPresentation(widget);
  const [base] = getWidgetSizes(widget);
  const enlarges =
    base !== undef && (widget.type === 'capability' || base.rows === SINGLE_LINE_ROWS);
  const widthScale = enlarges ? Math.max(1, widget.columnSpan / base.columns) : 1;
  const heightScale = enlarges ? Math.max(1, widget.rowSpan / base.rows) : 1;
  return {
    width: Math.max(minWidth * widthScale, widget.columnSpan * WIDGET_CELL_SIZE - WIDGET_GUTTER),
    height: Math.max(minHeight * heightScale, widget.rowSpan * WIDGET_CELL_SIZE - WIDGET_GUTTER),
  };
};

type Item = { widget: OverlayWidget; width: number; height: number };
type Size = { width: number; height: number };

const extent = (stack: readonly Item[]): Size => ({
  width: Math.max(...stack.map((item) => item.width)),
  height: stack.reduce((total, item) => total + item.height + WIDGET_GUTTER, -WIDGET_GUTTER),
});

/** A diagram follows the size of its saved cells on the image, never below its readable
 * minimum; readings keep one size so their type stays legible. */
const itemOf = (widget: OverlayWidget, cell: Size): Item => {
  const size = presentationSize(widget);
  if (!isDiagram(widget)) {
    return { widget, ...size };
  }
  const [minimum] = minimumPresentation(widget);
  const fitted =
    Math.min(widget.columnSpan * cell.width, widget.rowSpan * cell.height) - WIDGET_GUTTER;
  const side = Math.max(minimum, Math.floor(fitted));
  return { widget, width: side, height: side };
};

/** Widgets saved in one column on consecutive rows read as one stack, in saved order. */
const stacksOf = (widgets: readonly OverlayWidget[], cell: Size): Item[][] => {
  const stacks: Item[][] = [];
  for (const widget of [...widgets].sort((a, b) => a.row - b.row)) {
    const item = itemOf(widget, cell);
    const stack = stacks.find((candidate) => {
      const last = candidate.at(-1);
      return (
        last !== undef &&
        last.widget.column === widget.column &&
        last.widget.row + last.widget.rowSpan === widget.row
      );
    });
    if (stack) {
      stack.push(item);
    } else {
      stacks.push([item]);
    }
  }
  return stacks;
};

/** The stack's saved cells over the image, as the editor shows them. */
const savedCells = (stack: readonly Item[], layout: OverlayLayout, camera: Rect): Rect => {
  const [first] = stack;
  const last = stack.at(-1);
  if (!first || !last) {
    return { ...camera, width: 0, height: 0 };
  }
  const column = (first.widget.column - 1) / layout.columns;
  const row = (first.widget.row - 1) / layout.rows;
  const columnSpan = Math.max(...stack.map(({ widget }) => widget.columnSpan));
  const rowSpan = last.widget.row + last.widget.rowSpan - first.widget.row;
  return {
    x: camera.x + column * camera.width,
    y: camera.y + row * camera.height,
    width: (columnSpan * camera.width) / layout.columns,
    height: (rowSpan * camera.height) / layout.rows,
  };
};

/** Where the editor shows the stack: anchored within its saved cells. */
const savedRect = (stack: readonly Item[], layout: OverlayLayout, camera: Rect): Rect => {
  const size = extent(stack);
  const cells = savedCells(stack, layout, camera);
  const [horizontal, vertical] = stack[0] ? ANCHORS[stack[0].widget.anchor] : [0, 0];
  return {
    x: Math.round(cells.x + (cells.width - size.width) * horizontal),
    y: Math.round(cells.y + (cells.height - size.height) * vertical),
    ...size,
  };
};

/** As saved, then with diagrams narrowed, then with diagrams at their minimum. */
const variants = (stack: readonly Item[]): Item[][] => {
  const narrowed = stack.map((item) =>
    isDiagram(item.widget) ? { ...item, width: minimumPresentation(item.widget)[0] } : item,
  );
  const compact = narrowed.map((item) =>
    isDiagram(item.widget) ? { ...item, height: minimumPresentation(item.widget)[1] } : item,
  );
  return stack.some((item) => isDiagram(item.widget))
    ? [[...stack], narrowed, compact]
    : [[...stack]];
};

/** The free-space search clamps to its bounds; a clamped stack would still render at full size. */
const holds = (rect: Rect, stack: readonly Item[]): boolean => {
  const size = extent(stack);
  return rect.width >= size.width - 0.5 && rect.height >= size.height - 0.5;
};

const isFree = (rect: Rect, occupied: readonly Rect[]): boolean =>
  !occupied.some((other) => intersects(rect, other));

/** `bounds` is the visible image; `outer` the safe scene around it. */
type Scene = { bounds: Rect; outer: Rect; camera: Rect; occupied: Rect[] };
type Placement = { stack: Item[]; rect: Rect };

/** Where the editor shows the stack, moved only as far as it must to clear the
 * controls and other stacks, at the largest variant that fits free on the image.
 * Only a full image lets a stack overflow into the space around it instead of
 * overlapping; a clamped rectangle is never used, since widgets render at full size. */
const placeStack = (stack: Item[], layout: OverlayLayout, scene: Scene): Placement => {
  const { bounds, outer, camera, occupied } = scene;
  const within = (area: Rect): Placement[] =>
    variants(stack).map((variant) => ({
      stack: variant,
      rect: placeRect(savedRect(variant, layout, camera), area, occupied),
    }));
  const whole = (placement: Placement): boolean => holds(placement.rect, placement.stack);
  const free = (placement: Placement): boolean =>
    whole(placement) && isFree(placement.rect, occupied);
  const onImage = within(bounds);
  const around = within(outer);
  return (
    onImage.find((placement) => free(placement)) ??
    around.find((placement) => free(placement)) ??
    onImage.find((placement) => whole(placement)) ??
    around.find((placement) => whole(placement)) ?? {
      stack,
      rect: savedRect(stack, layout, camera),
    }
  );
};

/** Overlapping pairs plus widgets that spill out of the safe scene. */
const problems = (rects: readonly Rect[], obstacles: readonly Rect[], scene: Rect): number =>
  rects.reduce(
    (count, rect, index) =>
      count +
      [...rects.slice(index + 1), ...obstacles].filter((other) => intersects(rect, other, 0))
        .length +
      (rect.x < scene.x ||
      rect.y < scene.y ||
      rect.x + rect.width > scene.x + scene.width + 0.5 ||
      rect.y + rect.height > scene.y + scene.height + 0.5
        ? 1
        : 0),
    0,
  );

/** A placed stack hands each widget its own row, in saved order, at the stack width. */
const unstack = ({ stack, rect }: Placement, placements: Map<string, Rect>): void => {
  let top = rect.y;
  for (const { widget, height } of stack) {
    placements.set(widget.id, { x: rect.x, y: top, width: rect.width, height });
    top += height + WIDGET_GUTTER;
  }
};

const area = (stack: readonly Item[]): number => extent(stack).width * extent(stack).height;

const compose = (
  layout: OverlayLayout,
  scene: Omit<Scene, 'occupied'>,
  obstacles: readonly Rect[],
): Map<string, Rect> => {
  const occupied = [...obstacles];
  const placements = new Map<string, Rect>();
  // Larger stacks claim their space first; small ones fit around them.
  const cell = {
    width: scene.camera.width / layout.columns,
    height: scene.camera.height / layout.rows,
  };
  for (const stack of stacksOf(layout.widgets, cell).sort((a, b) => area(b) - area(a))) {
    const placement = placeStack(stack, layout, { ...scene, occupied });
    occupied.push(placement.rect);
    unstack(placement, placements);
  }
  return placements;
};

/** The part of the camera image inside the safe scene, in whole pixels. */
const visibleImage = (scene: Rect, camera: Rect): Rect => {
  const x = Math.ceil(Math.max(scene.x, camera.x));
  const y = Math.ceil(Math.max(scene.y, camera.y));
  return {
    x,
    y,
    width: Math.max(0, Math.floor(Math.min(scene.x + scene.width, camera.x + camera.width)) - x),
    height: Math.max(0, Math.floor(Math.min(scene.y + scene.height, camera.y + camera.height)) - y),
  };
};

/** Whole pixels keep instruments crisp and let neighbours sit exactly one gutter apart. */
const outward = (rect: Rect): Rect => ({
  x: Math.floor(rect.x),
  y: Math.floor(rect.y),
  width: Math.ceil(rect.x + rect.width) - Math.floor(rect.x),
  height: Math.ceil(rect.y + rect.height) - Math.floor(rect.y),
});

/** Rendering only: saved positions, footprints and identities are never rewritten.
 * Widgets stay on the visible image, where the layout editor shows them, unless
 * the image is too full to hold them without overlapping.
 * `scene` is the safe area, `reference` the camera image, in the same coordinates. */
export const presentWidgets = (
  layout: OverlayLayout,
  scene: Rect,
  options: { obstacles?: readonly Rect[]; reference?: Rect } = {},
): Map<string, Rect> => {
  const camera = options.reference ?? scene;
  const image = visibleImage(scene, camera);
  const obstacles = (options.obstacles ?? []).map((obstacle) => outward(obstacle));
  const inner = compose(
    layout,
    { bounds: inset(image, EDGE_INSET), outer: inset(scene, EDGE_INSET), camera },
    obstacles,
  );
  const innerProblems = problems([...inner.values()], obstacles, scene);
  if (innerProblems === 0) {
    return inner;
  }
  // A crowded scene may need the edge margin to keep instruments apart and inside.
  const edge = compose(layout, { bounds: image, outer: scene, camera }, obstacles);
  return problems([...edge.values()], obstacles, scene) < innerProblems ? edge : inner;
};
/* oxlint-enable no-magic-numbers, id-length, unicorn/no-array-sort */
