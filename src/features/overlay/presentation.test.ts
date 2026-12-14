/* oxlint-disable no-magic-numbers, id-length -- viewport and camera fixtures */
import { expect, it, vi } from 'vitest';

import type { OverlayLayout } from '@/stores/overlayTypes';

import { intersects, type Rect } from '@/features/cockpit/geometry';
import { createDefaultOverlayLayout, createViewingOverlayLayout } from '@/stores/overlayDefaults';
import { getWidgetSizes } from '@/stores/overlayWidgetSizes';

import { presentWidgets } from './presentation';

vi.mock('@/lib/log', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }));

const DESKTOP = { x: 0, y: 0, width: 1440, height: 872 };
const DESKTOP_CAMERA = { x: 138.66, y: 0, width: 1162.67, height: 872 };
const PORTRAIT = { x: 0, y: 0, width: 390, height: 844 };
const PORTRAIT_CAMERA = { x: 0, y: 276, width: 390, height: 292.5 };
const PORTRAIT_CONTROLS = [
  { x: 132, y: 8, width: 251, height: 44 },
  { x: 8, y: 720, width: 130, height: 116 },
  { x: 304, y: 666, width: 78, height: 170 },
];

const rectOf = (placements: Map<string, Rect>, id: string): Rect => {
  const rect = placements.get(id);
  if (!rect) {
    throw new Error(`Missing ${id}`);
  }
  return rect;
};

it('renders each widget at exactly its small, medium or large footprint', () => {
  const layout = createDefaultOverlayLayout('Sizes');
  const reading = layout.widgets.find((widget) => widget.type === 'thrusterRpm1');
  if (!reading) {
    throw new Error('Missing reading fixture');
  }
  for (const scene of [DESKTOP, PORTRAIT]) {
    const sizes = getWidgetSizes(reading).map(({ columns, rows }) => {
      const saved = { ...layout, widgets: [{ ...reading, columnSpan: columns, rowSpan: rows }] };
      return rectOf(presentWidgets(saved, scene), reading.id);
    });
    expect(sizes.map((rect) => [rect.width, rect.height])).toEqual([
      [92, 20],
      [116, 20],
      [152, 32],
    ]);
  }
});

it('keeps a saved stack together, in order and at one width', () => {
  const placements = presentWidgets(createDefaultOverlayLayout('Full'), DESKTOP, {
    reference: DESKTOP_CAMERA,
  });
  const rpms = Array.from({ length: 8 }, (_, index) =>
    rectOf(placements, `thruster-rpm-${index + 1}`),
  );
  for (const [index, rect] of rpms.entries()) {
    const previous = rpms[index - 1];
    if (previous) {
      expect(rect.y).toBe(previous.y + previous.height + 4);
    }
  }
  expect(new Set(rpms.map((rect) => rect.x)).size).toBe(1);
  expect(new Set(rpms.map((rect) => rect.width)).size).toBe(1);
});

it('keeps both pairs of piloting indicators together against the left edge', () => {
  const camera = { x: 0, y: 0, width: 1280, height: 720 };
  const placements = presentWidgets(createDefaultOverlayLayout('Piloting'), camera);
  const delay = rectOf(placements, 'connection-status');
  expect(rectOf(placements, 'recording').x).toBe(delay.x + delay.width + 4);
  const attitude = rectOf(placements, 'attitude');
  const work = rectOf(placements, 'work');
  expect(attitude.x).toBe(8);
  expect(attitude.y + attitude.height).toBe(camera.height - 8);
  expect(work.x).toBe(attitude.x);
  expect(work.y + work.height + 4).toBe(attitude.y);
});

const SCENES: readonly (readonly [Rect, Rect])[] = [
  [
    { x: 0, y: 0, width: 568, height: 320 },
    { x: 70.67, y: 0, width: 426.66, height: 320 },
  ],
  [
    { x: 0, y: 0, width: 320, height: 568 },
    { x: 0, y: 164, width: 320, height: 240 },
  ],
  [
    { x: 0, y: 0, width: 844, height: 390 },
    { x: 162, y: 0, width: 520, height: 390 },
  ],
  [
    { x: 0, y: 0, width: 1024, height: 768 },
    { x: 0, y: 0, width: 1024, height: 768 },
  ],
];

const strayRects = (placements: Map<string, Rect>, scene: Rect): string[] =>
  [...placements].flatMap(([id, rect]) => {
    const inside =
      rect.x >= scene.x &&
      rect.y >= scene.y &&
      rect.x + rect.width <= scene.x + scene.width + 0.01 &&
      rect.y + rect.height <= scene.y + scene.height + 0.01;
    const hits = [...placements].filter(
      ([other, next]) => other !== id && intersects(rect, next, 0),
    );
    return inside && hits.length === 0 ? [] : [id];
  });

const onImage = (rect: Rect, camera: Rect): boolean =>
  rect.x >= camera.x &&
  rect.y >= camera.y &&
  rect.x + rect.width <= camera.x + camera.width + 0.01 &&
  rect.y + rect.height <= camera.y + camera.height + 0.01;

/** The slim preset with an attitude diagram in the top-right corner. */
const withDiagram = (): OverlayLayout => {
  const layout = createViewingOverlayLayout('Viewing');
  return {
    ...layout,
    widgets: [
      ...layout.widgets,
      {
        id: 'attitude',
        type: 'attitudeScientific',
        column: 51,
        row: 5,
        columnSpan: 14,
        rowSpan: 14,
        anchor: 'topRight',
        options: {},
      },
    ],
  };
};

it('keeps desktop instruments on the image where the editor shows them', () => {
  const layout = withDiagram();
  const saved = JSON.stringify(layout);
  const placements = presentWidgets(layout, DESKTOP, { reference: DESKTOP_CAMERA });
  for (const [id, rect] of placements) {
    expect(onImage(rect, DESKTOP_CAMERA), id).toBe(true);
  }
  // Saved in the top-left corner: the image's corner, inside the edge margin.
  expect(rectOf(placements, 'connection-status').x).toBe(Math.ceil(DESKTOP_CAMERA.x) + 8);
  expect(rectOf(placements, 'connection-status').y).toBe(8);
  // The diagram fills its saved 14 by 14 cells, as in the editor.
  const side = Math.floor(
    Math.min((14 * DESKTOP_CAMERA.width) / 64, (14 * DESKTOP_CAMERA.height) / 48) - 4,
  );
  expect(rectOf(placements, 'attitude')).toMatchObject({ width: side, height: side });
  expect(JSON.stringify(layout)).toBe(saved);
});

it('keeps portrait instruments on the image and clear of the controls', () => {
  const placements = presentWidgets(withDiagram(), PORTRAIT, {
    reference: PORTRAIT_CAMERA,
    obstacles: PORTRAIT_CONTROLS,
  });
  for (const [id, rect] of placements) {
    expect(onImage(rect, PORTRAIT_CAMERA), id).toBe(true);
    expect(
      PORTRAIT_CONTROLS.some((control) => intersects(rect, control, 0)),
      id,
    ).toBe(false);
  }
  // The diagram follows its smaller cells on a phone image, down to its size's minimum.
  expect(rectOf(placements, 'attitude')).toMatchObject({ width: 120, height: 120 });
});

it('lets only a full image overflow into the space around it instead of overlapping', () => {
  const phone = { x: 0, y: 0, width: 320, height: 568 };
  const camera = { x: 0, y: 164, width: 320, height: 240 };
  const placements = presentWidgets(createDefaultOverlayLayout('Full'), phone, {
    reference: camera,
  });
  expect(strayRects(placements, phone)).toEqual([]);
  const outside = [...placements.values()].filter((rect) => !onImage(rect, camera));
  expect(outside.length).toBeGreaterThan(0);
  expect(outside.length).toBeLessThan(placements.size / 2);
});

it('leaves an interior widget where the editor shows it', () => {
  const layout = createViewingOverlayLayout('Custom');
  const [base] = layout.widgets;
  if (!base) {
    throw new Error('Missing widget fixture');
  }
  const custom: OverlayLayout = {
    ...layout,
    widgets: [{ ...base, id: 'custom', column: 30, row: 20, anchor: 'topLeft' }],
  };
  const rect = rectOf(presentWidgets(custom, PORTRAIT, { reference: PORTRAIT_CAMERA }), 'custom');
  expect(rect.x).toBe(Math.round((29 * 390) / 64));
  expect(rect.y).toBe(Math.round(276 + (19 * 292.5) / 48));
});

it('places everything inside the editor preview, where the scene is the image', () => {
  const preview = { x: 0, y: 0, width: 350, height: 262.5 };
  const placements = presentWidgets(createViewingOverlayLayout('Viewing'), preview);
  for (const [id, rect] of placements) {
    expect(rect.x, id).toBeGreaterThanOrEqual(8);
    expect(rect.x + rect.width, id).toBeLessThanOrEqual(342);
  }
  expect(rectOf(placements, 'connection-status')).toMatchObject({ x: 8, y: 8 });
});

it('keeps factory widgets apart and inside compact, phone and tablet scenes', () => {
  for (const layout of [createDefaultOverlayLayout('Full'), createViewingOverlayLayout('P')]) {
    const saved = JSON.stringify(layout);
    for (const [scene, reference] of SCENES) {
      expect(
        strayRects(presentWidgets(layout, scene, { reference }), scene),
        `${layout.id} ${scene.width}x${scene.height}`,
      ).toEqual([]);
    }
    expect(JSON.stringify(layout)).toBe(saved);
  }
});

it('never accepts a clamped stack that would render past the scene', () => {
  const layout = createViewingOverlayLayout('Tall');
  const [base] = layout.widgets;
  if (!base) {
    throw new Error('Missing widget fixture');
  }
  const diagram = {
    ...base,
    type: 'attitudeScientific' as const,
    column: 1,
    columnSpan: 20,
    rowSpan: 20,
  };
  const tall: OverlayLayout = {
    ...layout,
    widgets: [
      { ...diagram, id: 'upper', row: 1 },
      { ...diagram, id: 'lower', row: 21 },
    ],
  };
  const scene = { x: 0, y: 0, width: 1000, height: 480 };
  const placements = presentWidgets(tall, scene, {
    reference: { x: 350, y: 0, width: 300, height: 480 },
  });
  expect(strayRects(placements, scene)).toEqual([]);
});

it('overflows a stack taller than a short wide-camera image instead of clipping it', () => {
  const camera = { x: 0, y: 334.2, width: 390, height: 175.6 };
  const placements = presentWidgets(createDefaultOverlayLayout('Full'), PORTRAIT, {
    reference: camera,
    obstacles: PORTRAIT_CONTROLS,
  });
  expect(strayRects(placements, PORTRAIT)).toEqual([]);
});

it('keeps readings saved side by side together in their corner, one gutter apart', () => {
  const placements = presentWidgets(
    createDefaultOverlayLayout('Full'),
    { x: -162, y: 0, width: 844, height: 390 },
    {
      reference: { x: 0, y: 0, width: 520, height: 390 },
      obstacles: [
        { x: 498, y: 8, width: 176, height: 44 },
        { x: -154, y: 266, width: 130, height: 116 },
        { x: 596, y: 212, width: 78, height: 170 },
      ],
    },
  );
  // The three stacks of readings are one block: 116, 92 and 68 wide, 4 apart, ending 8 from the edge.
  expect(rectOf(placements, 'depth')).toMatchObject({ x: 228, y: 362 });
  expect(rectOf(placements, 'water-temperature')).toMatchObject({ x: 348, y: 338 });
  expect(rectOf(placements, 'current-draw')).toMatchObject({ x: 444, y: 338, width: 68 });
  for (const rect of placements.values()) {
    expect(Number.isInteger(rect.x) && Number.isInteger(rect.y)).toBe(true);
  }
});

it('keeps a widget free at its saved place there while a conflicting one moves', () => {
  const layout = createDefaultOverlayLayout('Full');
  // A recovery message in the middle of a portrait image displaces the mode buttons.
  const message = { x: 129, y: 380, width: 132, height: 80 };
  const placements = presentWidgets(layout, PORTRAIT, {
    reference: PORTRAIT_CAMERA,
    obstacles: [...PORTRAIT_CONTROLS, message],
  });
  expect(rectOf(placements, 'connection-status')).toMatchObject({
    x: 8,
    y: Math.ceil(PORTRAIT_CAMERA.y) + 8,
  });
  for (const rect of placements.values()) {
    expect(intersects(rect, message, 0)).toBe(false);
  }
});

/* oxlint-enable no-magic-numbers, id-length */
