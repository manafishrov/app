/* oxlint-disable no-magic-numbers, id-length, unicorn/no-array-sort -- physical sizes and rectangle geometry; sort fresh arrays for older native WebViews */
import type { OverlayLayout, OverlayWidget } from '@/stores/overlayTypes';

import {
  clampInto,
  visiblePart,
  EDGE_INSET,
  inset,
  intersects,
  outward,
  placeRect,
  type Rect,
} from '@/features/cockpit/geometry';

import { ANCHORS, isDiagram, minimumPresentation, presentationSize } from './presentationSize';
import { WIDGET_GUTTER } from './widgets/WidgetContent';

export { minimumPresentation, presentationSize } from './presentationSize';

const [undef] = [] as undefined[];

type Item = { widget: OverlayWidget; width: number; height: number };
type Size = { width: number; height: number };

const extent = (stack: readonly Item[]): Size => ({
  width: Math.max(...stack.map((item) => item.width)),
  height: stack.reduce((total, item) => total + item.height + WIDGET_GUTTER, -WIDGET_GUTTER),
});

/** A diagram follows the size of its saved cells on the image, never below its readable
 * minimum; readings keep one size so their type stays legible. */
const itemOf = (widget: OverlayWidget, cell: Size): Item => {
  if (!isDiagram(widget)) {
    return { widget, ...presentationSize(widget) };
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

/** Stacks saved side by side on the same rows, drawn as one block so they stay together. */
type Block = Item[][];

const columnSpanOf = (stack: readonly Item[]): number =>
  Math.max(...stack.map(({ widget }) => widget.columnSpan));
const rowEndOf = (stack: readonly Item[]): number => {
  const last = stack.at(-1);
  return last ? last.widget.row + last.widget.rowSpan : 0;
};

/** Whether `next` continues `stack` to the right: touching columns, the same rows and anchor. */
const adjoins = (stack: readonly Item[], next: readonly Item[]): boolean => {
  const [first] = stack;
  const [other] = next;
  return (
    first !== undef &&
    other !== undef &&
    !isDiagram(first.widget) &&
    !isDiagram(other.widget) &&
    first.widget.column + columnSpanOf(stack) === other.widget.column &&
    first.widget.row === other.widget.row &&
    rowEndOf(stack) === rowEndOf(next) &&
    first.widget.anchor === other.widget.anchor
  );
};

const firstColumn = (stack: readonly Item[]): number => {
  const [first] = stack;
  return first ? first.widget.column : 0;
};

/** Widgets keep one physical size while the grid scales with the image, so neighbours
 * saved edge to edge would drift apart. Joining them into a block keeps them touching. */
const blocksOf = (stacks: Item[][]): Block[] => {
  const blocks: Block[] = [];
  for (const stack of [...stacks].sort((a, b) => firstColumn(a) - firstColumn(b))) {
    const block = blocks.find((candidate) => {
      const last = candidate.at(-1);
      return last !== undef && adjoins(last, stack);
    });
    if (block) {
      block.push(stack);
    } else {
      blocks.push([stack]);
    }
  }
  return blocks;
};

const blockExtent = (block: Block): Size => ({
  // oxfmt-ignore
  width: block.reduce((total, stack) => total + extent(stack).width + WIDGET_GUTTER, -WIDGET_GUTTER),
  height: Math.max(...block.map((stack) => extent(stack).height)),
});

/** The block's saved cells over the image, as the editor shows them. */
const savedCells = (block: Block, layout: OverlayLayout, camera: Rect): Rect => {
  const [first] = block[0] ?? [];
  if (!first) {
    return { ...camera, width: 0, height: 0 };
  }
  const column = (first.widget.column - 1) / layout.columns;
  const row = (first.widget.row - 1) / layout.rows;
  const columnSpan = block.reduce((total, stack) => total + columnSpanOf(stack), 0);
  const rowSpan = rowEndOf(block[0] ?? []) - first.widget.row;
  return {
    x: camera.x + column * camera.width,
    y: camera.y + row * camera.height,
    width: (columnSpan * camera.width) / layout.columns,
    height: (rowSpan * camera.height) / layout.rows,
  };
};

/** A diagram anchors its stack even when a reading like Work sits above it. */
const savedRect = (block: Block, layout: OverlayLayout, camera: Rect): Rect => {
  const size = blockExtent(block);
  const cells = savedCells(block, layout, camera);
  const stack = block[0] ?? [];
  const anchor = stack.find(({ widget }) => isDiagram(widget)) ?? stack[0];
  const [horizontal, vertical] = anchor ? ANCHORS[anchor.widget.anchor] : [0, 0];
  return {
    x: Math.round(cells.x + (cells.width - size.width) * horizontal),
    y: Math.round(cells.y + (cells.height - size.height) * vertical),
    ...size,
  };
};

/** As saved, then with diagrams narrowed, then with diagrams at their minimum. */
const variants = (block: Block): Block[] => {
  const [stack] = block;
  if (!stack || block.length > 1 || !stack.some((item) => isDiagram(item.widget))) {
    return [block];
  }
  const narrowed = stack.map((item) =>
    isDiagram(item.widget) ? { ...item, width: minimumPresentation(item.widget)[0] } : item,
  );
  const compact = narrowed.map((item) =>
    isDiagram(item.widget) ? { ...item, height: minimumPresentation(item.widget)[1] } : item,
  );
  return [[[...stack]], [narrowed], [compact]];
};

/** The free-space search clamps to its bounds; a clamped block would still render at full size. */
const holds = (rect: Rect, block: Block): boolean => {
  const size = blockExtent(block);
  return rect.width >= size.width - 0.5 && rect.height >= size.height - 0.5;
};

const isFree = (rect: Rect, occupied: readonly Rect[]): boolean =>
  !occupied.some((other) => intersects(rect, other));

/** `bounds` is the visible image; `outer` the safe scene around it. */
type Scene = { bounds: Rect; outer: Rect; camera: Rect; occupied: Rect[] };
type Placement = { block: Block; rect: Rect };

/** Where the editor shows the block, moved only as far as it must to clear the
 * controls and other blocks, at the largest variant that fits free on the image.
 * Only a full image lets a block overflow into the space around it instead of
 * overlapping; a clamped rectangle is never used, since widgets render at full size. */
const placeBlock = (block: Block, layout: OverlayLayout, scene: Scene): Placement => {
  const { bounds, outer, camera, occupied } = scene;
  const within = (area: Rect): Placement[] =>
    variants(block).map((variant) => ({
      block: variant,
      rect: placeRect(savedRect(variant, layout, camera), area, occupied),
    }));
  const whole = (placement: Placement): boolean => holds(placement.rect, placement.block);
  const free = (placement: Placement): boolean =>
    whole(placement) && isFree(placement.rect, occupied);
  const onImage = within(bounds);
  const around = within(outer);
  return (
    onImage.find((placement) => free(placement)) ??
    around.find((placement) => free(placement)) ??
    onImage.find((placement) => whole(placement)) ??
    around.find((placement) => whole(placement)) ?? {
      block,
      rect: savedRect(block, layout, camera),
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

/** A placed block occupies its rectangle. Its stacks sit side by side, each handing
 * its widgets their own row, in saved order, at the stack's width. */
const claim = (placement: Placement, occupied: Rect[], placements: Map<string, Rect>): void => {
  occupied.push(placement.rect);
  let left = placement.rect.x;
  for (const stack of placement.block) {
    const { width } = extent(stack);
    let top = placement.rect.y;
    for (const { widget, height } of stack) {
      placements.set(widget.id, { x: left, y: top, width, height });
      top += height + WIDGET_GUTTER;
    }
    left += width + WIDGET_GUTTER;
  }
};

const area = (block: Block): number => blockExtent(block).width * blockExtent(block).height;

/** Larger blocks claim their space first. Blocks free where they are saved stay
 * there in a first pass, so only those in conflict move, around all of them. */
const compose = (
  layout: OverlayLayout,
  scene: Omit<Scene, 'occupied'>,
  obstacles: readonly Rect[],
): Map<string, Rect> => {
  const occupied = [...obstacles];
  const placements = new Map<string, Rect>();
  const cell = {
    width: scene.camera.width / layout.columns,
    height: scene.camera.height / layout.rows,
  };
  const { bounds } = scene;
  const moved = blocksOf(stacksOf(layout.widgets, cell))
    // A block wider than the image falls apart into its stacks.
    .flatMap((block) =>
      blockExtent(block).width <= bounds.width ? [block] : block.map((stack) => [stack]),
    )
    .sort((a, b) => area(b) - area(a))
    .filter((block) => {
      const rect = clampInto(savedRect(block, layout, scene.camera), bounds);
      const pinned = rect.width <= bounds.width && rect.height <= bounds.height;
      if (pinned && isFree(rect, occupied)) {
        claim({ block, rect }, occupied, placements);
        return false;
      }
      return true;
    });
  for (const block of moved) {
    claim(placeBlock(block, layout, { ...scene, occupied }), occupied, placements);
  }
  return placements;
};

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
  const image = visiblePart(scene, camera);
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
