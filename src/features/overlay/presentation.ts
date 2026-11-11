/* oxlint-disable no-magic-numbers, id-length, unicorn/no-array-sort -- physical sizes and rectangle geometry; sort fresh arrays for older native WebViews */
import type { OverlayLayout, OverlayWidget } from '@/stores/overlayTypes';

import {
  distance,
  EDGE_INSET,
  inset,
  intersects,
  placeRect,
  type Rect,
} from '@/features/cockpit/geometry';
import { getWidgetSizes, SINGLE_LINE_ROWS } from '@/stores/overlayWidgetSizes';

import { WIDGET_CELL_SIZE, WIDGET_GUTTER } from './widgets/WidgetContent';

const [undef] = [] as undefined[];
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
    return [96, 46];
  }
  // The depth bank keeps room for its edit affordance beside the value.
  if (widget.type === 'desiredDepth') {
    return [116, 46];
  }
  if (widget.type === 'currentDepth' || widget.type === 'batteryLevel') {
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

/** Widgets saved in one column on consecutive rows read as one stack, in saved order. */
const stacksOf = (widgets: readonly OverlayWidget[]): Item[][] => {
  const stacks: Item[][] = [];
  for (const widget of [...widgets].sort((a, b) => a.row - b.row)) {
    const item = { widget, ...presentationSize(widget) };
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
    x: cells.x + (cells.width - size.width) * horizontal,
    y: cells.y + (cells.height - size.height) * vertical,
    ...size,
  };
};

type Edges = { left: boolean; right: boolean; top: boolean; bottom: boolean };

/** The scene edges a stack was saved against. */
const edgesOf = (stack: readonly Item[], layout: OverlayLayout): Edges => {
  const touches = (test: (widget: OverlayWidget) => boolean): boolean =>
    stack.some(({ widget }) => test(widget));
  return {
    left: touches((widget) => widget.column === 1),
    right: touches((widget) => widget.column + widget.columnSpan - 1 === layout.columns),
    top: touches((widget) => widget.row === 1),
    bottom: touches((widget) => widget.row + widget.rowSpan - 1 === layout.rows),
  };
};

/** The saved rectangle moved flush against each of its edges. */
const projected = (rect: Rect, edges: Edges, bounds: Rect): Rect => {
  const x = edges.left ? bounds.x : bounds.x + bounds.width - rect.width;
  const y = edges.top ? bounds.y : bounds.y + bounds.height - rect.height;
  return {
    ...rect,
    x: edges.left || edges.right ? x : rect.x,
    y: edges.top || edges.bottom ? y : rect.y,
  };
};

/** Strips along each edge; a stack may slide only along the edges it was saved against. */
const edgeStrips = (rect: Rect, edges: Edges, bounds: Rect): Rect[] =>
  [
    edges.left && { ...bounds, width: rect.width },
    edges.right && { ...bounds, x: bounds.x + bounds.width - rect.width, width: rect.width },
    edges.top && { ...bounds, height: rect.height },
    edges.bottom && { ...bounds, y: bounds.y + bounds.height - rect.height, height: rect.height },
  ].filter((strip): strip is Rect => strip !== false);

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

const isFree = (rect: Rect, occupied: readonly Rect[]): boolean =>
  !occupied.some((other) => intersects(rect, other));

/** The free-space search clamps to its bounds; a clamped stack would still render at full size. */
const holds = (rect: Rect, stack: readonly Item[]): boolean => {
  const size = extent(stack);
  return rect.width >= size.width - 0.5 && rect.height >= size.height - 0.5;
};

type Scene = { bounds: Rect; camera: Rect; occupied: Rect[] };
type Placement = { stack: Item[]; rect: Rect };

/** The nearest free spot off the image along the stack's saved edges, if any. */
const alongEdges = (stack: Item[], layout: OverlayLayout, scene: Scene): Placement | undefined => {
  const { bounds, camera, occupied } = scene;
  const blocked = [...occupied, camera];
  const edges = edgesOf(stack, layout);
  for (const variant of variants(stack)) {
    const wanted = projected(savedRect(variant, layout, camera), edges, bounds);
    const [nearest] = edgeStrips(wanted, edges, bounds)
      .map((strip) => placeRect(wanted, strip, blocked))
      .filter((rect) => holds(rect, variant) && isFree(rect, blocked))
      .sort((a, b) => distance(a, wanted) - distance(b, wanted));
    if (nearest) {
      return { stack: variant, rect: nearest };
    }
  }
  return undef;
};

/** A stack saved against an edge slides along it to the nearest free space off the
 * image. Failing that, and for interior stacks, the nearest free space to where the
 * editor shows it, at the largest variant the scene can hold. */
const placeStack = (stack: Item[], layout: OverlayLayout, scene: Scene): Placement => {
  const { bounds, camera, occupied } = scene;
  const fallbacks = variants(stack).map((variant) => ({
    stack: variant,
    rect: placeRect(savedRect(variant, layout, camera), bounds, occupied),
  }));
  return (
    alongEdges(stack, layout, scene) ??
    fallbacks.find((placement) => holds(placement.rect, placement.stack)) ??
    fallbacks.at(-1) ?? { stack, rect: savedRect(stack, layout, camera) }
  );
};

/** Overlapping pairs plus widgets that spill out of the scene. */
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
  for (const stack of stacksOf(layout.widgets).sort((a, b) => area(b) - area(a))) {
    const placement = placeStack(stack, layout, { ...scene, occupied });
    occupied.push(placement.rect);
    unstack(placement, placements);
  }
  return placements;
};

/** Rendering only: saved positions, footprints and identities are never rewritten.
 * `scene` is the safe area, `reference` the camera image, in the same coordinates. */
export const presentWidgets = (
  layout: OverlayLayout,
  scene: Rect,
  options: { obstacles?: readonly Rect[]; reference?: Rect } = {},
): Map<string, Rect> => {
  const camera = options.reference ?? scene;
  const obstacles = options.obstacles ?? [];
  const inner = compose(layout, { bounds: inset(scene, EDGE_INSET), camera }, obstacles);
  const innerProblems = problems([...inner.values()], obstacles, scene);
  if (innerProblems === 0) {
    return inner;
  }
  // A crowded scene may need the edge margin to keep instruments apart and inside.
  const edge = compose(layout, { bounds: scene, camera }, obstacles);
  return problems([...edge.values()], obstacles, scene) < innerProblems ? edge : inner;
};
/* oxlint-enable no-magic-numbers, id-length, unicorn/no-array-sort */
