/** Small, deterministic free-space placement shared by instruments and touch controls. */
/* oxlint-disable id-length -- conventional rectangle coordinates */
export type Rect = { x: number; y: number; width: number; height: number };
export const CLEARANCE = 4;
/** Every floating element keeps this distance from the safe scene edge. Mirrors --cockpit-gap. */
export const EDGE_INSET = 8;
export const inset = (rect: Rect, amount: number): Rect => ({
  x: rect.x + amount,
  y: rect.y + amount,
  width: Math.max(0, rect.width - amount - amount),
  height: Math.max(0, rect.height - amount - amount),
});
/** Whole pixels, grown to cover the original. */
export const outward = (rect: Rect): Rect => ({
  x: Math.floor(rect.x),
  y: Math.floor(rect.y),
  width: Math.ceil(rect.x + rect.width) - Math.floor(rect.x),
  height: Math.ceil(rect.y + rect.height) - Math.floor(rect.y),
});
/** The part of `rect` inside `bounds`, in whole pixels. */
export const visiblePart = (bounds: Rect, rect: Rect): Rect => {
  const x = Math.ceil(Math.max(bounds.x, rect.x));
  const y = Math.ceil(Math.max(bounds.y, rect.y));
  return {
    x,
    y,
    width: Math.max(0, Math.floor(Math.min(bounds.x + bounds.width, rect.x + rect.width)) - x),
    height: Math.max(0, Math.floor(Math.min(bounds.y + bounds.height, rect.y + rect.height)) - y),
  };
};
/** Moved the least distance to lie inside `bounds`, where it fits. */
export const clampInto = (rect: Rect, bounds: Rect): Rect => ({
  ...rect,
  x: Math.max(bounds.x, Math.min(rect.x, bounds.x + bounds.width - rect.width)),
  y: Math.max(bounds.y, Math.min(rect.y, bounds.y + bounds.height - rect.height)),
});
const OVERLAP_WEIGHT = 1_000_000;
const SQUARED = 2;
export const intersects = (first: Rect, second: Rect, gap = CLEARANCE): boolean =>
  first.x < second.x + second.width + gap &&
  second.x < first.x + first.width + gap &&
  first.y < second.y + second.height + gap &&
  second.y < first.y + first.height + gap;
const clamp = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(value, high));
export const distance = (first: Rect, second: Rect): number =>
  (first.x - second.x) ** SQUARED + (first.y - second.y) ** SQUARED;
const overlapArea = (first: Rect, second: Rect): number =>
  Math.max(
    0,
    Math.min(first.x + first.width + CLEARANCE, second.x + second.width) -
      Math.max(first.x - CLEARANCE, second.x),
  ) *
  Math.max(
    0,
    Math.min(first.y + first.height + CLEARANCE, second.y + second.height) -
      Math.max(first.y - CLEARANCE, second.y),
  );
const candidates = (wanted: Rect, bounds: Rect, occupied: readonly Rect[]): Rect[] => {
  const width = Math.min(wanted.width, bounds.width);
  const height = Math.min(wanted.height, bounds.height);
  const right = bounds.x + bounds.width - width;
  const bottom = bounds.y + bounds.height - height;
  const xs = [
    wanted.x,
    bounds.x,
    right,
    ...occupied.flatMap((rect) => [rect.x - width - CLEARANCE, rect.x + rect.width + CLEARANCE]),
  ];
  const ys = [
    wanted.y,
    bounds.y,
    bottom,
    ...occupied.flatMap((rect) => [rect.y - height - CLEARANCE, rect.y + rect.height + CLEARANCE]),
  ];
  return [...new Set(xs.map((value) => clamp(value, bounds.x, right)))].flatMap((x) =>
    [...new Set(ys.map((value) => clamp(value, bounds.y, bottom)))].map((y) => ({
      x,
      y,
      width,
      height,
    })),
  );
};
/** Try the requested anchor, then actual obstacle edges. Impossible layouts stay visible. */
export const placeRect = (wanted: Rect, bounds: Rect, occupied: readonly Rect[]): Rect => {
  let best = wanted;
  let score = Number.POSITIVE_INFINITY;
  for (const candidate of candidates(wanted, bounds, occupied)) {
    const next =
      occupied.reduce((area, rect) => area + overlapArea(candidate, rect), 0) * OVERLAP_WEIGHT +
      distance(candidate, wanted);
    if (next < score) {
      best = candidate;
      score = next;
    }
  }
  return best;
};
/* oxlint-enable id-length */
