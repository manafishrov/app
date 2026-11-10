/* oxlint-disable no-magic-numbers, id-length, max-statements, unicorn/no-array-sort -- viewport and saved geometry fixtures */
import { expect, it } from 'vitest';

import { intersects, placeRect } from '@/features/cockpit/geometry';
import { createDefaultOverlayLayout } from '@/stores/overlayDefaults';

import { presentWidgets } from './presentation';

it('keeps factory widget stacks separated and ordered at compact and tablet camera sizes', () => {
  const layout = createDefaultOverlayLayout('Factory');
  const saved = JSON.stringify(layout);
  const viewports: readonly (readonly [number, number])[] = [
    [320, 240],
    [426.66, 320],
    [520, 390],
    [1024, 768],
  ];
  for (const [width, height] of viewports) {
    const rectangles = presentWidgets(layout, { x: 0, y: 0, width, height });
    const entries = [...rectangles];
    for (const [id, rect] of entries) {
      expect(rect.x, id).toBeGreaterThanOrEqual(0);
      expect(rect.y, id).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width, id).toBeLessThanOrEqual(width + 0.01);
      expect(rect.y + rect.height, id).toBeLessThanOrEqual(height + 0.01);
      expect(
        entries.filter(([otherId, other]) => otherId !== id && intersects(rect, other, 0)),
        id,
      ).toEqual([]);
    }
    const rpms = Array.from({ length: 8 }, (_, index) =>
      rectangles.get(`thruster-rpm-${index + 1}`),
    );
    expect(rpms.map((rect) => rect && rect.y)).toEqual(
      rpms.map((rect) => rect && rect.y).sort((first, second) => Number(first) - Number(second)),
    );
    expect(new Set(rpms.map((rect) => rect && rect.x)).size).toBeLessThanOrEqual(2);
  }
  expect(JSON.stringify(layout)).toBe(saved);
});

it('aligns the saved bottom reading groups below a portrait image when the complete row fits', () => {
  const layout = createDefaultOverlayLayout('Portrait row');
  const before = JSON.stringify(layout);
  const placements = presentWidgets(
    layout,
    { x: 0, y: 0, width: 390, height: 844 },
    {
      reference: { x: 0, y: 276, width: 390, height: 292.5 },
      obstacles: [{ x: 308, y: 690, width: 78, height: 150 }],
    },
  );
  const groups = ['depth', 'electronics-temperature', 'battery'].map((id) => {
    const rect = placements.get(id);
    if (!rect) {
      throw new Error(`Missing ${id}`);
    }
    return rect;
  });
  expect(new Set(groups.map((rect) => rect.y + rect.height)).size).toBe(1);
  expect(groups.every((rect) => rect.y > 568)).toBe(true);
  const columns = groups.map((rect) => rect.x);
  expect(columns).toEqual([...columns].sort((first, second) => first - second));
  expect(JSON.stringify(layout)).toBe(before);
});
it('uses available letterbox space without changing a saved custom widget or its identity', () => {
  const layout = createDefaultOverlayLayout('Custom');
  layout.widgets = layout.widgets.filter((widget) => widget.id === 'target-depth');
  const [widget] = layout.widgets;
  if (!widget) {
    throw new Error('Missing target fixture');
  }
  widget.id = 'custom-target';
  widget.column = 20;
  widget.row = 20;
  const saved = JSON.stringify(layout);
  const result = presentWidgets(layout, { x: 0, y: 0, width: 320, height: 240 });
  expect([...result.keys()]).toEqual(['custom-target']);
  expect(result.get('custom-target')).toMatchObject({ width: 116, height: 46 });
  expect(JSON.stringify(layout)).toBe(saved);
});
it('places a control beside occupied readings and never manufactures a smaller hit area', () => {
  const occupied = [
    { x: 0, y: 60, width: 120, height: 180 },
    { x: 230, y: 150, width: 90, height: 90 },
  ];
  const placed = placeRect(
    { x: 0, y: 144, width: 44, height: 96 },
    { x: 0, y: 0, width: 320, height: 240 },
    occupied,
  );
  expect(occupied.some((other) => intersects(placed, other))).toBe(false);
  expect(placed).toMatchObject({ width: 44, height: 96 });
});

it('extends minimum presentations into free letterboxing when a wide camera is too short', () => {
  const layout = createDefaultOverlayLayout('Factory');
  const placements = [
    ...presentWidgets(
      layout,
      { x: 0, y: 0, width: 320, height: 568 },
      { reference: { x: 0, y: 194, width: 320, height: 180 } },
    ),
  ];
  for (const [id, rect] of placements) {
    expect(
      placements.filter(([otherId, other]) => id !== otherId && intersects(rect, other, 0)),
      id,
    ).toEqual([]);
    expect(rect.y + rect.height, id).toBeLessThanOrEqual(568);
  }
});

it('enlarges supported reading sizes on phones without changing saved configuration', () => {
  const layout = createDefaultOverlayLayout('Reading sizes');
  const reading = layout.widgets.find((widget) => widget.type === 'currentDepth');
  if (!reading) {
    throw new Error('Missing reading fixture');
  }
  const sizes = [
    [10, 2],
    [13, 3],
    [16, 4],
  ] as const;
  for (const width of [320, 390]) {
    const rectangles = sizes.map(([columnSpan, rowSpan]) => {
      const saved = { ...layout, widgets: [{ ...reading, columnSpan, rowSpan }] };
      const serialized = JSON.stringify(saved);
      const rect = presentWidgets(saved, { x: 0, y: 0, width, height: 568 }).get(reading.id);
      expect(JSON.stringify(saved)).toBe(serialized);
      if (!rect) {
        throw new Error('Missing reading presentation');
      }
      return rect;
    });
    expect(rectangles.map((rect) => Math.round(rect.width))).toEqual([116, 151, 186]);
    expect(rectangles.map((rect) => rect.height)).toEqual([24, 36, 48]);
  }
});

it('clamps an enlarged capability to the available scene without changing its saved size', () => {
  const layout = createDefaultOverlayLayout('Capability');
  layout.widgets = [
    {
      id: 'array',
      type: 'capability',
      anchor: 'center',
      column: 1,
      row: 1,
      columnSpan: 40,
      rowSpan: 10,
      options: { sourceKind: 'reading', sourceId: 'array', display: 'array' },
    },
  ];
  const saved = JSON.stringify(layout);
  const rect = presentWidgets(
    layout,
    { x: 0, y: 0, width: 320, height: 568 },
    { reference: { x: 0, y: 0, width: 320, height: 240 } },
  ).get('array');
  if (!rect) {
    throw new Error('Missing capability presentation');
  }
  expect(rect.width).toBe(304);
  expect(rect.height).toBeCloseTo((68 * 10) / 6);
  expect(JSON.stringify(layout)).toBe(saved);
});

it('uses portrait letterboxing for complete edge groups and leaves central custom instruments on the image', () => {
  const layout = createDefaultOverlayLayout('Portrait');
  const saved = JSON.stringify(layout);
  const camera = { x: 0, y: 276, width: 390, height: 292.5 };
  const obstacles = [{ x: 168, y: 8, width: 214, height: 44 }];
  const placements = presentWidgets(
    layout,
    { x: 0, y: 0, width: 390, height: 844 },
    {
      reference: camera,
      obstacles,
    },
  );
  for (const widget of layout.widgets.filter((item) => item.type.startsWith('thrusterRpm'))) {
    const rect = placements.get(widget.id);
    expect(rect).toBeDefined();
    if (rect) {
      expect(rect.y + rect.height).toBeLessThan(camera.y);
      expect(obstacles.some((obstacle) => intersects(rect, obstacle))).toBe(false);
    }
  }
  const [source] = layout.widgets;
  if (!source) {
    throw new Error('Missing source widget');
  }
  const center = { ...source, id: 'custom-center', column: 25, row: 20, anchor: 'center' as const };
  const custom = presentWidgets(
    { ...layout, widgets: [center] },
    { x: 0, y: 0, width: 390, height: 844 },
    { reference: camera },
  ).get(center.id);
  expect(custom && custom.y).toBeGreaterThan(camera.y);
  expect(custom && custom.y + custom.height).toBeLessThan(camera.y + camera.height);
  expect(JSON.stringify(layout)).toBe(saved);
});
