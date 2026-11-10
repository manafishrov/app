/* oxlint-disable no-magic-numbers, id-length, unicorn/no-array-sort -- saved and physical rectangle geometry */
import type { Rect } from '@/features/cockpit/geometry';

import { columnOf, fits, placeGroup, type Group, type Scene } from './presentationGroups';
const [undef] = [] as undefined[];
/** Adjacent saved bottom banks share a baseline if the complete row fits. */
type PlacementContext = { bounds: Rect; scene: Scene; occupied: Rect[] };
type Candidate = { group: Group; rect: Rect };
// oxlint-disable-next-line max-statements -- bottom-up row and baseline construction
const rowCandidates = (
  bottom: Group[],
  columns: number,
  context: PlacementContext,
): Candidate[] => {
  const { bounds, scene, occupied } = context;
  const portrait = bounds.height > bounds.width;
  const rows: Group[][] = [];
  for (let end = bottom.length; end > 0; end -= columns) {
    rows.push(bottom.slice(Math.max(0, end - columns), end));
  }
  const totalHeight = rows.reduce(
    (total, row) => total + Math.max(...row.map((group) => group.rect.height)) + 8,
    -8,
  );
  const completePortraitRow = portrait && columns === bottom.length;
  let baseline = completePortraitRow
    ? scene.reference.y + scene.reference.height + 16 + totalHeight
    : bounds.y + bounds.height - 4;
  const candidates: { group: Group; rect: Rect }[] = [];
  const right = Math.min(
    scene.reference.x + scene.reference.width - 2,
    ...occupied
      .filter(
        (rect) =>
          rect.x > bounds.x + bounds.width / 2 &&
          rect.y + rect.height > baseline - totalHeight &&
          rect.y < baseline,
      )
      .map((rect) => rect.x - 4),
  );
  const width = Math.max(
    ...rows.map((row) => row.reduce((total, group) => total + group.rect.width + 8, -8)),
  );
  for (const row of rows) {
    let left = completePortraitRow ? bounds.x + (bounds.width - width) / 2 : right - width;
    for (const group of row) {
      candidates.push({
        group,
        rect: { ...group.rect, x: left, y: baseline - group.rect.height },
      });
      left += group.rect.width + 8;
    }
    baseline -= Math.max(...row.map((group) => group.rect.height)) + 8;
  }
  return candidates;
};
const inside = (rect: Rect, context: PlacementContext): boolean => {
  const { bounds, occupied } = context;
  return (
    rect.x >= bounds.x &&
    rect.y >= bounds.y &&
    rect.x + rect.width <= bounds.x + bounds.width &&
    rect.y + rect.height <= bounds.y + bounds.height &&
    fits(rect, bounds, occupied)
  );
};
// oxlint-disable-next-line max-statements -- verify saved adjacency, try row counts, then commit placements
export const placeBottomRow = (
  groups: Group[],
  context: PlacementContext,
  result: Map<string, Rect>,
): Set<Group> => {
  const { scene, occupied } = context;
  const bottom = groups
    .filter(({ items }) => items[0] !== undef && items[0].widget.row >= scene.rows * 0.8)
    .sort((first, second) => columnOf(first.items) - columnOf(second.items));
  if (
    bottom.length < 2 ||
    bottom.some((group, index) => {
      const previous = bottom[index - 1];
      return (
        previous !== undef &&
        columnOf(previous.items) +
          Math.max(...previous.items.map(({ widget }) => widget.columnSpan)) !==
          columnOf(group.items)
      );
    })
  ) {
    return new Set();
  }
  for (let columns = bottom.length; columns >= 1; columns -= 1) {
    const candidates = rowCandidates(bottom, columns, context);
    if (candidates.every(({ rect }) => inside(rect, context))) {
      for (const { group, rect } of candidates) {
        placeGroup(group, rect, result);
        occupied.push(rect);
      }
      return new Set(bottom);
    }
  }
  return new Set();
};
