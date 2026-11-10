/* oxlint-disable no-magic-numbers, id-length -- saved and physical rectangle geometry */
import type { OverlayWidget } from '@/stores/overlayTypes';

import { intersects, placeRect, type Rect } from '@/features/cockpit/geometry';
import { getWidgetSizes } from '@/stores/overlayWidgetSizes';
const [undef] = [] as undefined[];
export type Item = { widget: OverlayWidget; rect: Rect };
export const stackRect = (stack: Item[]): Rect => {
  const [first] = stack;
  if (!first) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  return {
    x: first.rect.x,
    y: first.rect.y,
    width: Math.max(...stack.map((item) => item.rect.width)),
    height: stack.reduce((total, item) => total + item.rect.height + 4, -4),
  };
};
/** Protect groups saved along the bottom edge before placing tall side stacks. */
export const atBottom = (stack: Item[], rows: number): boolean =>
  stack.some(({ widget }) => widget.row + widget.rowSpan - 1 === rows);
export const columnOf = (stack: Item[]): number => {
  const [first] = stack;
  return first ? first.widget.column : 0;
};
export type Scene = {
  reference: Rect;
  rows: number;
  columns: number;
  obstacles: readonly Rect[];
  bottomHeight: number;
};
export type Group = { items: Item[]; rect: Rect; columns: number };
const isRpm = (stack: Item[]): boolean =>
  stack.length > 1 && stack.every(({ widget }) => widget.type.startsWith('thrusterRpm'));
export const sideOf = (stack: Item[], columns: number): 'left' | 'right' | undefined => {
  if (stack.every(({ widget }) => widget.column === 1)) {
    return 'left';
  }
  if (stack.every(({ widget }) => widget.column + widget.columnSpan - 1 === columns)) {
    return 'right';
  }
  return undef;
};
export const fits = (rect: Rect, bounds: Rect, occupied: readonly Rect[]): boolean =>
  rect.width <= bounds.width &&
  rect.height <= bounds.height &&
  !occupied.some((other) => intersects(rect, other));

/** Keep tertiary readings at a deliberate reference size across camera aspects.
 * Explicit saved enlargement still multiplies the footprint and contents. */
const referenceReadings = (stack: Item[]): Item[] =>
  stack.map((item) => {
    const [base] = getWidgetSizes(item.widget);
    if (!base) {
      return item;
    }
    return {
      ...item,
      rect: {
        ...item.rect,
        width: Math.min(item.rect.width, 116 * Math.max(1, item.widget.columnSpan / base.columns)),
        height: Math.min(item.rect.height, 24 * Math.max(1, item.widget.rowSpan / base.rows)),
      },
    };
  });

const freeHeight = (group: Group, bounds: Rect, scene: Scene): { top: number; height: number } => {
  const { items, rect } = group;
  const x =
    sideOf(items, scene.columns) === 'left'
      ? bounds.x + 4
      : bounds.x + bounds.width - rect.width - 4;
  const sideObstacles = scene.obstacles.filter(
    (other) => other.x < x + rect.width && other.x + other.width > x,
  );
  const top = Math.max(
    bounds.y + 4,
    ...sideObstacles
      .filter((other) => other.y < bounds.y + bounds.height / 2)
      .map((other) => other.y + other.height + 8),
  );
  const bottom = Math.min(
    bounds.y + bounds.height - scene.bottomHeight - 8,
    ...sideObstacles
      .filter((other) => other.y >= bounds.y + bounds.height / 2)
      .map((other) => other.y - 8),
  );
  return {
    top,
    height: bounds.height > bounds.width ? Math.max(0, scene.reference.y - 8 - top) : bottom - top,
  };
};
// oxlint-disable-next-line max-statements -- reference-size fitting and optional two-column folding
export const groupFor = (stack: Item[], bounds: Rect, scene: Scene): Group => {
  const side = sideOf(stack, scene.columns);
  const items = isRpm(stack) && side ? referenceReadings(stack) : stack;
  const rect = stackRect(items);
  if (atBottom(items, scene.rows)) {
    // A reference-sized instrument can shrink within its bottom-anchored cell.
    // Keep its contiguous group against that bottom edge instead of leaving a gap.
    const bottom = Math.max(...items.map((item) => item.rect.y + item.rect.height));
    rect.y = Math.max(rect.y, Math.min(bottom, bounds.y + bounds.height - 4) - rect.height);
  }
  if (!isRpm(items) || !side) {
    return { items, rect, columns: 1 };
  }
  const width = Math.max(...items.map((item) => item.rect.width));
  const height = Math.max(...items.map((item) => item.rect.height));
  const space = freeHeight({ items, rect, columns: 1 }, bounds, scene);
  const fold = rect.height > space.height && width * 2 + 4 <= bounds.width;
  return {
    items,
    columns: fold ? 2 : 1,
    rect: fold
      ? {
          x: side === 'left' ? bounds.x + 4 : bounds.x + bounds.width - width * 2 - 8,
          y: space.top,
          width: width * 2 + 4,
          height: Math.ceil(items.length / 2) * (height + 4) - 4,
        }
      : rect,
  };
};

// oxlint-disable-next-line max-statements -- eligibility, region, and obstacle checks form one placement decision
const portraitPlacement = (
  group: Group,
  geometry: { bounds: Rect; scene: Scene; occupied: readonly Rect[] },
): Rect | undefined => {
  const { bounds, scene, occupied } = geometry;
  const { items, rect } = group;
  const [first] = items;
  if (!first) {
    return undef;
  }
  const side = sideOf(items, scene.columns);
  const bottom = first.widget.row >= scene.rows * 0.8;
  if (bounds.height > bounds.width && (bottom || side || first.widget.row <= 2)) {
    const region = bottom
      ? {
          ...bounds,
          y: scene.reference.y + scene.reference.height + 8,
          height: bounds.y + bounds.height - scene.reference.y - scene.reference.height - 8,
        }
      : { ...bounds, height: scene.reference.y - bounds.y - 8 };
    const wanted = {
      ...rect,
      y: bottom || first.widget.row <= 2 ? region.y + 8 : region.y + region.height - rect.height,
    };
    const placed = placeRect(wanted, region, occupied);
    if (fits(rect, region, []) && fits(placed, region, occupied)) {
      return placed;
    }
    /* A top-edge group taller than the letterbox can use it and spill along
       the image edge instead of sitting wholly over the camera. */
    if (!bottom && side && first.widget.row <= scene.rows / 4) {
      const spill = placeRect({ ...wanted, y: region.y + 8 }, bounds, occupied);
      if (fits(spill, bounds, occupied)) {
        return spill;
      }
    }
  }
  return undef;
};
/** Margin preferences follow saved edges, never widget IDs. An insufficient
 * margin can spill onto the image, while the ordinary collision fallback remains. */
// oxlint-disable-next-line max-statements -- ordered portrait, side, and original placement preferences
export const preferredPlacement = (
  group: Group,
  geometry: { bounds: Rect; scene: Scene; occupied: readonly Rect[] },
): Rect => {
  const { bounds, scene, occupied } = geometry;
  const { items, rect } = group;
  const [first] = items;
  if (!first) {
    return rect;
  }
  const side = sideOf(items, scene.columns);
  const inLetterbox = portraitPlacement(group, geometry);
  if (inLetterbox) {
    return inLetterbox;
  }
  if (side && !atBottom(items, scene.rows)) {
    const wanted = {
      ...rect,
      x: side === 'left' ? bounds.x + 4 : bounds.x + bounds.width - rect.width - 4,
    };
    const placed = placeRect(wanted, bounds, occupied);
    if (fits(placed, bounds, occupied)) {
      return placed;
    }
  }
  return placeRect(rect, bounds, occupied);
};

export const placeGroup = (group: Group, placed: Rect, result: Map<string, Rect>): void => {
  let top = placed.y;
  const cellWidth = (placed.width - (group.columns - 1) * 4) / group.columns;
  for (const [index, { widget, rect }] of group.items.entries()) {
    result.set(widget.id, {
      ...rect,
      x: placed.x + (index % group.columns) * (cellWidth + 4),
      y: top,
    });
    if (index % group.columns === group.columns - 1) {
      top +=
        Math.max(
          ...group.items
            .slice(index - group.columns + 1, index + 1)
            .map((item) => item.rect.height),
        ) + 4;
    }
  }
};

export const alignLeading = (
  groups: Group[],
  leading: Group[],
  geometry: { bounds: Rect; scene: Scene },
): void => {
  const { bounds, scene } = geometry;
  const sideWidth = Math.max(
    0,
    ...groups
      .filter(
        (candidate) =>
          !leading.includes(candidate) && sideOf(candidate.items, scene.columns) === 'left',
      )
      .map((candidate) => candidate.rect.width),
  );
  const top = Math.max(
    bounds.y,
    ...scene.obstacles
      .filter((rect) => rect.y < bounds.y + bounds.height / 2)
      .map((rect) => rect.y + rect.height),
  );
  for (const group of leading) {
    if (bounds.height > bounds.width && group.rect.height + 16 < scene.reference.y - top) {
      group.rect.x = bounds.x + sideWidth + 8;
    }
  }
};
