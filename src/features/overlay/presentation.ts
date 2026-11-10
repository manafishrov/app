/* oxlint-disable unicorn/no-array-sort -- sort only fresh local arrays; support older native WebViews */
import type { OverlayLayout, OverlayWidget } from '@/stores/overlayTypes';

import { EDGE_INSET, inset, intersects, placeRect, type Rect } from '@/features/cockpit/geometry';
import { getWidgetSizes, SINGLE_LINE_ROWS } from '@/stores/overlayWidgetSizes';

import {
  alignLeading,
  stackRect,
  atBottom,
  columnOf,
  groupFor,
  preferredPlacement,
  placeGroup,
  sideOf,
  type Item,
  type Scene,
} from './presentationGroups';
import { placeBottomRow } from './presentationRows';

const [undef] = [] as undefined[];
const HALF = 0.5;
const COMPACT_ATTITUDE_SPAN = 14;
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
/* oxlint-disable no-magic-numbers, id-length -- physical presentations and coordinate geometry */
const isDiagram = (widget: OverlayWidget): boolean =>
  widget.type === 'attitudeScientific' || widget.type === 'attitudeClassic';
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
  if (widget.type.startsWith('attitude')) {
    return [112, 112];
  }
  if (widget.type.startsWith('thrusterRpm')) {
    return [80, 20];
  }
  if (widget.type === 'capability') {
    const [base] = getWidgetSizes(widget);
    const width = base ? base.columns * 12 - 4 : 100;
    const height = base ? base.rows * 12 - 4 : 24;
    return widget.options.sourceKind === 'action'
      ? [Math.max(112, width), Math.max(46, height)]
      : [width, Math.max(24, height)];
  }
  return [100, 24];
};
// oxlint-disable-next-line max-statements -- anchor expansion uses both grid and physical dimensions
const requestedRect = (
  widget: OverlayWidget,
  layout: OverlayLayout,
  geometry: { reference: Rect; available: Rect },
): Rect => {
  const { reference: bounds, available } = geometry;
  const [minWidth, minHeight] = minimumPresentation(widget);
  const [base] = getWidgetSizes(widget);
  const enlarge =
    base !== undef && (widget.type === 'capability' || base.rows === SINGLE_LINE_ROWS);
  const diagram = isDiagram(widget);
  let widthScale = enlarge ? Math.max(1, widget.columnSpan / base.columns) : 1;
  let heightScale = enlarge ? Math.max(1, widget.rowSpan / base.rows) : 1;
  if (diagram) {
    widthScale = Math.max(1, widget.columnSpan / COMPACT_ATTITUDE_SPAN);
    heightScale = Math.max(1, widget.rowSpan / COMPACT_ATTITUDE_SPAN);
  }
  const cellWidth = (widget.columnSpan * bounds.width) / layout.columns - 4;
  const cellHeight = (widget.rowSpan * bounds.height) / layout.rows - 4;
  // A larger camera grid should not enlarge a 2D instrument beyond its saved
  // Reference size. Choosing a larger footprint still increases that reference.
  const widthLimit = diagram ? Math.max(minWidth, widget.columnSpan * 12 - 4) : available.width;
  const heightLimit = diagram ? Math.max(minHeight, widget.rowSpan * 12 - 4) : available.height;
  const width = Math.min(available.width, widthLimit, Math.max(minWidth * widthScale, cellWidth));
  const height = Math.min(
    available.height,
    heightLimit,
    Math.max(minHeight * heightScale, cellHeight),
  );
  const [horizontal, vertical] = ANCHORS[widget.anchor];
  return {
    x:
      bounds.x +
      ((widget.column - 1) * bounds.width) / layout.columns +
      2 +
      (cellWidth - width) * horizontal,
    y:
      bounds.y +
      ((widget.row - 1) * bounds.height) / layout.rows +
      2 +
      (cellHeight - height) * vertical,
    width,
    height,
  };
};
/** Contiguous saved columns form one stack. Its identities and reading order survive expansion. */
const stacksFor = (items: Item[]): Item[][] => {
  const stacks: Item[][] = [];
  for (const item of items.sort((a, b) => a.widget.row - b.widget.row)) {
    const stack = stacks.find((group) => {
      const last = group.at(-1);
      return (
        last !== undef &&
        last.widget.column === item.widget.column &&
        last.widget.row + last.widget.rowSpan === item.widget.row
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
const alignDepthWidths = (stacks: Item[][]): void => {
  for (const stack of stacks) {
    if (
      stack.every(({ widget }) => widget.type === 'currentDepth' || widget.type === 'desiredDepth')
    ) {
      const width = Math.max(...stack.map(({ rect }) => rect.width));
      for (const item of stack) {
        item.rect.width = width;
      }
    }
  }
};
type Geometry = { bounds: Rect; reference: Rect };
/** Space between the safe edge and the image on a stack's saved side, if any. */
const sideMargin = (stack: Item[], layout: OverlayLayout, geometry: Geometry): number => {
  const { bounds, reference } = geometry;
  const side = sideOf(stack, layout.columns);
  if (!side || atBottom(stack, layout.rows)) {
    return 0;
  }
  return side === 'left'
    ? reference.x - bounds.x - EDGE_INSET
    : bounds.x + bounds.width - reference.x - reference.width - EDGE_INSET;
};
/** A side diagram that can shrink into the camera's letterbox margin uses it
 * instead of straddling the image edge. Readings keep their saved text size. */
const fitSideMargins = (stacks: Item[][], layout: OverlayLayout, geometry: Geometry): void => {
  for (const stack of stacks.filter((items) => items.every(({ widget }) => isDiagram(widget)))) {
    const margin = sideMargin(stack, layout, geometry);
    const width = Math.max(...stack.map(({ rect }) => rect.width));
    const minimum = Math.max(...stack.map(({ widget }) => minimumPresentation(widget)[0]));
    if (width > margin && minimum <= margin) {
      // Only narrow: the diagram scales to fit and the readings keep its full height.
      for (const { rect } of stack) {
        rect.width = margin;
      }
    }
  }
};
const orderStacks = (stacks: Item[][], rows: number): Item[][] =>
  stacks.sort((first, second) => {
    const firstBottom = atBottom(first, rows);
    const secondBottom = atBottom(second, rows);
    if (firstBottom !== secondBottom) {
      return firstBottom ? -1 : 1;
    }
    return firstBottom
      ? columnOf(second) - columnOf(first)
      : stackRect(second).height - stackRect(first).height;
  });

// oxlint-disable-next-line max-statements -- place leading groups, aligned rows, then remaining saved groups
const placeStacks = (
  stacks: Item[][],
  bounds: Rect,
  options: Omit<Scene, 'bottomHeight'>,
): Map<string, Rect> => {
  const result = new Map<string, Rect>();
  const occupied = [...options.obstacles];
  const scene = {
    ...options,
    bottomHeight: Math.max(
      0,
      ...stacks
        .filter((stack) => stack[0] !== undef && stack[0].widget.row >= options.rows * 0.8)
        .map((stack) => stackRect(stack).height),
    ),
  };
  const groups = stacks.map((stack) => groupFor(stack, bounds, scene));
  const leading = groups.filter(
    ({ items }) => sideOf(items, options.columns) === 'left' && atBottom(items, options.rows),
  );
  alignLeading(groups, leading, { bounds, scene });
  for (const group of leading) {
    const placed = preferredPlacement(group, { bounds, scene, occupied });
    placeGroup(group, placed, result);
    occupied.push(placed);
  }
  const aligned = placeBottomRow(groups, { bounds, scene, occupied }, result);
  for (const group of leading) {
    aligned.add(group);
  }
  for (const group of groups.filter((candidate) => !aligned.has(candidate))) {
    const placed = preferredPlacement(group, { bounds, scene, occupied });
    placeGroup(group, placed, result);
    occupied.push(placed);
  }
  return result;
};

const collisionCount = (placements: Map<string, Rect>, obstacles: readonly Rect[]): number => {
  const rectangles = [...placements.values()];
  return rectangles.reduce(
    (count, rect, index) =>
      count +
      [...rectangles.slice(index + 1), ...obstacles].filter((other) => intersects(rect, other, 0))
        .length,
    0,
  );
};

const fallbackPlacement = (
  stacks: Item[][],
  bounds: Rect,
  obstacles: readonly Rect[],
): Map<string, Rect> => {
  const fallback = new Map<string, Rect>();
  const occupied = [...obstacles];
  for (const stack of [...stacks].sort((a, b) => stackRect(b).height - stackRect(a).height)) {
    const group = { items: stack, rect: stackRect(stack), columns: 1 };
    const placed = placeRect(group.rect, bounds, occupied);
    placeGroup(group, placed, fallback);
    occupied.push(placed);
  }
  return fallback;
};

const compose = (
  layout: OverlayLayout,
  geometry: Geometry,
  obstacles: readonly Rect[],
): Map<string, Rect> => {
  const { bounds, reference } = geometry;
  const stacks = stacksFor(
    layout.widgets.map((widget) => ({
      widget,
      rect: requestedRect(widget, layout, { reference, available: bounds }),
    })),
  );
  alignDepthWidths(stacks);
  fitSideMargins(stacks, layout, geometry);
  const edgeFirst = placeStacks(orderStacks([...stacks], layout.rows), bounds, {
    obstacles,
    reference,
    rows: layout.rows,
    columns: layout.columns,
  });
  if (collisionCount(edgeFirst, obstacles) === 0) {
    return edgeFirst;
  }
  // When the scene has no room for the preferred composition, keep saved runs
  // Vertical and try their original collision placement before accepting overlap.
  const fallback = fallbackPlacement(stacks, bounds, obstacles);
  return collisionCount(fallback, obstacles) < collisionCount(edgeFirst, obstacles)
    ? fallback
    : edgeFirst;
};

/** Rendering only: persisted grid positions, footprints and IDs are never rewritten. */
export const presentWidgets = (
  layout: OverlayLayout,
  scene: Rect,
  options: { obstacles?: readonly Rect[]; reference?: Rect } = {},
): Map<string, Rect> => {
  const reference = options.reference ?? scene;
  const obstacles = options.obstacles ?? [];
  const inner = compose(layout, { bounds: inset(scene, EDGE_INSET), reference }, obstacles);
  if (collisionCount(inner, obstacles) === 0) {
    return inner;
  }
  // A crowded scene may need the edge margin to keep instruments apart.
  const edge = compose(layout, { bounds: scene, reference }, obstacles);
  return collisionCount(edge, obstacles) < collisionCount(inner, obstacles) ? edge : inner;
};
/* oxlint-enable no-magic-numbers, id-length */
