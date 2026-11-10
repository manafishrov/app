/* oxlint-disable no-magic-numbers, id-length, max-statements, unicorn/no-array-sort -- saved geometry and viewport fixtures */
import { expect, it } from 'vitest';

import { createDefaultOverlayLayout, createPilotingOverlayLayout } from '@/stores/overlayDefaults';

import { presentWidgets } from './presentation';

it('uses a short portrait margin before spilling a saved top-edge instrument onto the image', () => {
  const layout = createPilotingOverlayLayout('Piloting');
  const saved = JSON.stringify(layout);
  const reference = { x: 0, y: 164, width: 320, height: 240 };
  const result = presentWidgets(
    layout,
    { x: 0, y: 0, width: 320, height: 568 },
    {
      reference,
      obstacles: [{ x: 62, y: 8, width: 250, height: 44 }],
    },
  );
  const attitude = result.get('attitude');
  if (!attitude) {
    throw new Error('Missing attitude');
  }
  expect(attitude.width).toBe(112);
  expect(attitude.height).toBe(112);
  expect(attitude.y).toBeGreaterThanOrEqual(52);
  expect(attitude.y + attitude.height - reference.y).toBeLessThanOrEqual(8);
  expect(JSON.stringify(layout)).toBe(saved);
});

it('keeps 2D attitude at its saved reference size and its group on the bottom edge', () => {
  for (const type of ['attitudeScientific', 'attitudeClassic'] as const) {
    const layout = createDefaultOverlayLayout('Attitude reference');
    const attitude = layout.widgets.find((widget) => widget.id === 'attitude');
    if (!attitude) {
      throw new Error('Missing attitude fixture');
    }
    attitude.type = type;
    const bounds = { x: 0, y: 28, width: 1440, height: 872 };
    const reference = { x: 138.66, y: 28, width: 1162.67, height: 872 };
    const saved = JSON.stringify(layout);
    const placements = presentWidgets(layout, bounds, { reference });
    const diagram = placements.get(attitude.id);
    const work = placements.get('work');
    if (!diagram || !work) {
      throw new Error('Missing group placement');
    }
    expect(diagram.width).toBe(164);
    expect(diagram.height).toBe(164);
    expect(diagram.y + diagram.height).toBe(892);
    expect(work.y + work.height + 4).toBe(diagram.y);
    expect(JSON.stringify(layout)).toBe(saved);
    const larger = { ...attitude, row: 29, rowSpan: 20, columnSpan: 20 };
    const enlarged = presentWidgets({ ...layout, widgets: [larger] }, bounds, { reference }).get(
      attitude.id,
    );
    if (!enlarged) {
      throw new Error('Missing enlarged attitude');
    }
    expect(enlarged.width).toBe(236);
    expect(enlarged.height).toBe(236);
    const phone = { x: 0, y: 0, width: 320, height: 568 };
    const camera = { x: 0, y: 164, width: 320, height: 240 };
    const compact = presentWidgets({ ...layout, widgets: [attitude] }, phone, {
      reference: camera,
    }).get(attitude.id);
    const expanded = presentWidgets({ ...layout, widgets: [larger] }, phone, {
      reference: camera,
    }).get(attitude.id);
    if (!compact || !expanded) {
      throw new Error('Missing compact attitude');
    }
    expect(compact.width).toBe(112);
    expect(compact.height).toBe(112);
    expect(expanded.width).toBe(160);
    expect(expanded.height).toBe(160);
  }
});

it('moves side readings into desktop letterboxing without reducing an enlarged saved reading', () => {
  const layout = createDefaultOverlayLayout('Margins');
  const bounds = { x: 0, y: 0, width: 1440, height: 872 };
  const reference = { x: 138.66, y: 0, width: 1162.67, height: 872 };
  const result = presentWidgets(layout, bounds, { reference });
  const modes = result.get('stabilization');
  const rpm = result.get('thruster-rpm-1');
  if (!modes || !rpm) {
    throw new Error('Missing placement');
  }
  expect(modes.x + modes.width).toBeLessThan(reference.x);
  expect(rpm.x).toBeGreaterThan(reference.x + reference.width);
  expect(rpm.width).toBe(116);
  const reading = layout.widgets.find((widget) => widget.id === 'thruster-rpm-1');
  if (!reading) {
    throw new Error('Missing fixture');
  }
  const enlarged = { ...reading, column: 49, columnSpan: 16, rowSpan: 4 };
  const large = presentWidgets({ ...layout, widgets: [enlarged] }, bounds, { reference }).get(
    reading.id,
  );
  if (!large) {
    throw new Error('Missing enlarged placement');
  }
  expect(large.width).toBeGreaterThan(rpm.width);
  expect(large.height).toBeGreaterThan(rpm.height);
});

it('folds only contiguous side RPM runs in saved order and preserves a deliberate gap', () => {
  const layout = createDefaultOverlayLayout('Fold');
  layout.widgets = layout.widgets.filter((widget) => widget.type.startsWith('thrusterRpm'));
  const bounds = { x: 0, y: 0, width: 568, height: 320 };
  const options = {
    reference: { x: 70.67, y: 0, width: 426.67, height: 320 },
    obstacles: [
      { x: 346, y: 8, width: 214, height: 44 },
      { x: 500, y: 164, width: 64, height: 152 },
    ],
  };
  const saved = JSON.stringify(layout);
  const folded = presentWidgets(layout, bounds, options);
  for (let index = 1; index <= 8; index += 2) {
    const left = folded.get(`thruster-rpm-${index}`);
    const right = folded.get(`thruster-rpm-${index + 1}`);
    if (!left || !right) {
      throw new Error('Missing folded row');
    }
    expect(left.y).toBe(right.y);
    expect(right.x).toBe(left.x + left.width + 4);
  }
  expect(JSON.stringify(layout)).toBe(saved);
  const last = layout.widgets.at(-1);
  if (!last) {
    throw new Error('Missing fixture');
  }
  last.row += 2;
  const separated = presentWidgets(layout, bounds, options);
  const beforeGap = separated.get('thruster-rpm-7');
  const afterGap = separated.get('thruster-rpm-8');
  if (!beforeGap || !afterGap) {
    throw new Error('Missing separated readings');
  }
  expect(afterGap.y).not.toBe(beforeGap.y);
});

it('keeps the compact portrait reading banks in saved order between the touch controls', () => {
  const layout = createDefaultOverlayLayout('Compact ordered banks');
  const saved = JSON.stringify(layout);
  const placements = presentWidgets(
    layout,
    { x: 0, y: 0, width: 320, height: 568 },
    {
      reference: { x: 0, y: 164, width: 320, height: 240 },
      obstacles: [
        { x: 98, y: 8, width: 214, height: 44 },
        { x: 4, y: 448, width: 116, height: 116 },
        { x: 252, y: 412, width: 64, height: 152 },
      ],
    },
  );
  const banks = ['target-depth', 'water-temperature', 'current-draw'].map((id) => {
    const rect = placements.get(id);
    if (!rect) {
      throw new Error(`Missing ${id}`);
    }
    return rect;
  });
  expect(new Set(banks.map((rect) => rect.x)).size).toBe(1);
  expect(banks.map((rect) => rect.y)).toEqual(banks.map((rect) => rect.y).sort((a, b) => a - b));
  expect(JSON.stringify(layout)).toBe(saved);
});

it('aligns tablet reading banks beside controls that stop just above their baseline', () => {
  const layout = createDefaultOverlayLayout('Tablet row');
  const placements = presentWidgets(
    layout,
    { x: 0, y: 0, width: 1024, height: 768 },
    {
      obstacles: [
        { x: 802, y: 8, width: 214, height: 44 },
        { x: 4, y: 632, width: 164, height: 132 },
        { x: 908, y: 560, width: 112, height: 204 },
      ],
    },
  );
  const bottoms = ['depth', 'electronics-temperature', 'battery'].map((id) => {
    const rect = placements.get(id);
    if (!rect) {
      throw new Error(`Missing ${id}`);
    }
    expect(rect.x + rect.width).toBeLessThanOrEqual(904);
    return rect.y + rect.height;
  });
  expect(new Set(bottoms).size).toBe(1);
});

it('keeps RPM reference sizing consistent across desktop camera aspects and saved enlargement', () => {
  const layout = createDefaultOverlayLayout('RPM aspects');
  layout.widgets = layout.widgets.filter((widget) => widget.type.startsWith('thrusterRpm'));
  for (const aspect of [4 / 3, 16 / 9, 2.22]) {
    const width = Math.min(1440, 872 * aspect);
    const height = Math.min(872, 1440 / aspect);
    const reference = { x: (1440 - width) / 2, y: (872 - height) / 2, width, height };
    const bounds = { x: 0, y: 0, width: 1440, height: 872 };
    const base = presentWidgets(layout, bounds, { reference }).get('thruster-rpm-1');
    if (!base) {
      throw new Error('Missing reference bank');
    }
    expect(base.width).toBe(116);
    expect(base.height).toBeGreaterThanOrEqual(20);
    expect(base.height).toBeLessThanOrEqual(24);
    const enlarged = structuredClone(layout);
    for (const [index, widget] of enlarged.widgets.entries()) {
      widget.column = 49;
      widget.columnSpan = 16;
      widget.row = 1 + index * 4;
      widget.rowSpan = 4;
    }
    const large = presentWidgets(enlarged, bounds, { reference }).get('thruster-rpm-1');
    if (!large) {
      throw new Error('Missing enlarged bank');
    }
    expect(large.width).toBeCloseTo(185.6);
    expect(large.height).toBe(48);
  }
});

it('narrows a side attitude into the desktop letterbox instead of straddling the image edge', () => {
  const layout = createPilotingOverlayLayout('Piloting');
  const saved = JSON.stringify(layout);
  const scene = { x: 0, y: 0, width: 1440, height: 872 };
  const reference = { x: 138.66, y: 0, width: 1162.67, height: 872 };
  const attitude = presentWidgets(layout, scene, { reference }).get('attitude');
  if (!attitude) {
    throw new Error('Missing attitude');
  }
  expect(attitude.x).toBeGreaterThanOrEqual(reference.x + reference.width + 8);
  expect(attitude.x + attitude.width).toBeCloseTo(1432);
  expect(attitude.height).toBe(164);
  expect(JSON.stringify(layout)).toBe(saved);
});
