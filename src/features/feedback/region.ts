export type Region = { left: number; top: number; width: number; height: number };
const GUTTER = 8;
const SIDES = 2;
const MAX_WIDTH = 368;
const MAX_HEIGHT = 192;
const HALF = 0.5;
const MIN_WIDTH = 264;

const intersects = (first: Region, second: Region): boolean =>
  first.left < second.left + second.width &&
  first.left + first.width > second.left &&
  first.top < second.top + second.height &&
  first.top + first.height > second.top;

const subtractControl = (spaces: Region[], control: Region): Region[] => {
  const obstacle = {
    left: control.left - GUTTER,
    top: control.top - GUTTER,
    width: control.width + GUTTER * SIDES,
    height: control.height + GUTTER * SIDES,
  };
  return spaces.flatMap((space) =>
    intersects(space, obstacle)
      ? [
          { ...space, width: obstacle.left - space.left },
          {
            ...space,
            left: obstacle.left + obstacle.width,
            width: space.left + space.width - obstacle.left - obstacle.width,
          },
          { ...space, height: obstacle.top - space.top },
          {
            ...space,
            top: obstacle.top + obstacle.height,
            height: space.top + space.height - obstacle.top - obstacle.height,
          },
        ].filter((candidate) => candidate.width > 0 && candidate.height > 0)
      : [space],
  );
};

/** Keep feedback inside the image and out of the floating controls, including on rotation. */
// oxlint-disable-next-line max-statements -- Clip the scene, subtract controls and select the largest readable space.
export const sceneFeedbackRegion = (
  camera: Region,
  viewport: Region,
  actions: Region | readonly Region[] | null,
): Region => {
  const left = Math.max(camera.left, viewport.left) + GUTTER;
  const top = Math.max(camera.top, viewport.top) + GUTTER;
  const right = Math.min(camera.left + camera.width, viewport.left + viewport.width) - GUTTER;
  const bottom = Math.min(camera.top + camera.height, viewport.top + viewport.height) - GUTTER;
  const bounds = { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  let controls: readonly Region[] = [];
  if (actions) {
    controls = 'left' in actions ? [actions] : actions;
  }
  let spaces = [bounds];
  for (const control of controls) {
    spaces = subtractControl(spaces, control);
  }

  const score = (space: Region): number =>
    Math.min(MAX_HEIGHT, space.height) * Math.min(MAX_WIDTH, space.width);
  const readable = spaces.filter((space) => space.width >= Math.min(MIN_WIDTH, bounds.width));
  const candidates = readable.length > 0 ? readable : spaces;
  let best = candidates[0] ?? bounds;
  for (const candidate of candidates) {
    if (score(candidate) > score(best)) {
      best = candidate;
    }
  }
  const width = Math.min(MAX_WIDTH, best.width);
  const height = Math.min(MAX_HEIGHT, best.height);
  return {
    left: best.left + (best.width - width) * HALF,
    top: best.top + best.height - height,
    width,
    height,
  };
};
