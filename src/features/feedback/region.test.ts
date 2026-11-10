import { expect, it } from 'vitest';

import { sceneFeedbackRegion } from './region';
/* oxlint-disable no-magic-numbers -- Captured viewport and camera geometry. */
it.each([
  {
    viewport: { left: 0, top: 0, width: 320, height: 568 },
    camera: { left: 8, top: 199, width: 304, height: 228 },
    actions: { left: 235, top: 196, width: 69, height: 44 },
  },
  {
    viewport: { left: 0, top: 0, width: 844, height: 390 },
    camera: { left: 212, top: 70, width: 419, height: 314 },
    actions: { left: 12, top: 68, width: 118, height: 44 },
  },
  {
    viewport: { left: 0, top: 0, width: 390, height: 520 },
    camera: { left: 63, top: 186, width: 263, height: 197 },
    actions: { left: 305, top: 196, width: 69, height: 44 },
  },
])(
  'bounds feedback inside the camera and below intersecting scene actions ($viewport.width)',
  ({ viewport, camera, actions }) => {
    const region = sceneFeedbackRegion(camera, viewport, actions);
    expect(region.left).toBeGreaterThanOrEqual(camera.left);
    expect(region.top).toBeGreaterThanOrEqual(camera.top);
    expect(region.left + region.width).toBeLessThanOrEqual(camera.left + camera.width);
    expect(region.top + region.height).toBeLessThanOrEqual(camera.top + camera.height);
    expect(region.top + region.height).toBeLessThanOrEqual(viewport.height);
    expect(region.height).toBeGreaterThanOrEqual(100);
  },
);

it('avoids multiple underlaid controls while keeping room for readable feedback', () => {
  const camera = { left: 0, top: 0, width: 568, height: 320 };
  const controls = [
    { left: 8, top: 8, width: 210, height: 52 },
    { left: 226, top: 8, width: 164, height: 44 },
    { left: 8, top: 150, width: 100, height: 162 },
    { left: 460, top: 150, width: 100, height: 162 },
  ];
  const region = sceneFeedbackRegion(camera, camera, controls);
  expect(region.width).toBeGreaterThanOrEqual(264);
  expect(region.height).toBeGreaterThanOrEqual(60);
  for (const control of controls) {
    expect(
      region.left >= control.left + control.width ||
        region.left + region.width <= control.left ||
        region.top >= control.top + control.height ||
        region.top + region.height <= control.top,
    ).toBe(true);
  }
});
