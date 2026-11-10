import { describe, expect, it } from 'vitest';

import {
  createDefaultOverlayConfig,
  createPilotingOverlayLayout,
  DEFAULT_OVERLAY_LAYOUT_ID,
  PILOTING_OVERLAY_LAYOUT_ID,
} from '@/stores/overlayDefaults';
import { normaliseLayout } from '@/stores/overlayLayout';
import { OverlayWidgetType, type OverlayLayout } from '@/stores/overlayTypes';

import { getOverlayWidgetPlacement, overlayWidgetPlacements } from './definitions';

const [undef] = [] as undefined[];

describe('overlay widget placements', () => {
  it('covers every widget type', () => {
    expect(new Set(Object.keys(overlayWidgetPlacements))).toEqual(
      new Set(Object.values(OverlayWidgetType)),
    );
  });

  it('gives every widget a usable default span', () => {
    for (const placement of Object.values(overlayWidgetPlacements)) {
      expect(placement.defaultColumnSpan).toBeGreaterThan(0);
      expect(placement.defaultRowSpan).toBeGreaterThan(0);
    }
  });

  it('keeps every attitude footprint square', () => {
    for (const type of [
      OverlayWidgetType.attitudeClassic,
      OverlayWidgetType.attitudeModel3D,
      OverlayWidgetType.attitudeScientific,
    ]) {
      for (const size of overlayWidgetPlacements[type].sizes) {
        expect(size.columns).toBe(size.rows);
      }
    }
  });

  it('returns undefined for a type it does not know', () => {
    // A layout stored by a newer build can reference a type this build lacks.
    // The renderer must skip it rather than throw.
    expect(getOverlayWidgetPlacement('fromTheFuture')).toBe(undef);
  });
});

type Placement = [id: string, type: string, rect: number[], anchor: string];

const placements = (layout: OverlayLayout): Placement[] =>
  layout.widgets.map((widget) => [
    widget.id,
    widget.type,
    [widget.column, widget.row, widget.columnSpan, widget.rowSpan],
    widget.anchor,
  ]);

/* oxlint-disable no-magic-numbers -- grid coordinates are the data itself */
// Mirrors `assert_default_overlay_layouts` in `src-tauri/src/models/config.rs`.
const RUST_PILOTING: Placement[] = [
  ['connection-status', 'connectionStatus', [1, 1, 8, 2], 'topRight'],
  ['recording', 'recording', [9, 1, 8, 2], 'topRight'],
  ['stabilization', 'autoStabilization', [1, 22, 3, 3], 'left'],
  ['depth-hold', 'depthHold', [1, 25, 3, 3], 'left'],
  ['attitude', 'attitudeScientific', [51, 5, 14, 14], 'topRight'],
  ['target-depth', 'desiredDepth', [55, 43, 10, 2], 'right'],
  ['depth', 'currentDepth', [55, 45, 10, 2], 'right'],
  ['battery', 'batteryLevel', [55, 47, 10, 2], 'right'],
];
const RUST_FULL: Placement[] = [
  ['connection-status', 'connectionStatus', [1, 1, 8, 2], 'topRight'],
  ['recording', 'recording', [9, 1, 8, 2], 'topRight'],
  ['stabilization', 'autoStabilization', [1, 22, 3, 3], 'left'],
  ['depth-hold', 'depthHold', [1, 25, 3, 3], 'left'],
  ['attitude', 'attitudeScientific', [1, 35, 14, 14], 'bottomLeft'],
  ['thruster-rpm-1', 'thrusterRpm1', [55, 17, 10, 2], 'bottomRight'],
  ['thruster-rpm-2', 'thrusterRpm2', [55, 19, 10, 2], 'bottomRight'],
  ['thruster-rpm-3', 'thrusterRpm3', [55, 21, 10, 2], 'bottomRight'],
  ['thruster-rpm-4', 'thrusterRpm4', [55, 23, 10, 2], 'bottomRight'],
  ['thruster-rpm-5', 'thrusterRpm5', [55, 25, 10, 2], 'bottomRight'],
  ['thruster-rpm-6', 'thrusterRpm6', [55, 27, 10, 2], 'bottomRight'],
  ['thruster-rpm-7', 'thrusterRpm7', [55, 29, 10, 2], 'bottomRight'],
  ['thruster-rpm-8', 'thrusterRpm8', [55, 31, 10, 2], 'bottomRight'],
  ['depth', 'currentDepth', [35, 47, 10, 2], 'topLeft'],
  ['target-depth', 'desiredDepth', [35, 45, 10, 2], 'topLeft'],
  ['water-temperature', 'waterTemperature', [45, 45, 10, 2], 'right'],
  ['electronics-temperature', 'electronicsTemperature', [45, 47, 10, 2], 'right'],
  ['current-draw', 'currentDraw', [55, 45, 10, 2], 'right'],
  ['battery', 'batteryLevel', [55, 47, 10, 2], 'right'],
  ['work', 'workIndicator', [1, 33, 8, 2], 'right'],
];
/* oxlint-enable no-magic-numbers */

describe('factory overlay layouts', () => {
  const config = createDefaultOverlayConfig({ full: 'Full', piloting: 'Piloting' });

  it('matches the Rust-side fresh config', () => {
    expect(config.activeLayoutId).toBe(PILOTING_OVERLAY_LAYOUT_ID);
    expect(config.layouts.map((layout) => [layout.id, layout.name])).toEqual([
      [PILOTING_OVERLAY_LAYOUT_ID, 'Piloting'],
      [DEFAULT_OVERLAY_LAYOUT_ID, 'Full'],
    ]);
    expect(config.layouts.map((layout) => placements(layout))).toEqual([RUST_PILOTING, RUST_FULL]);
  });

  it.each(config.layouts)('keeps $name valid and stable on the current grid', (layout) => {
    for (const widget of layout.widgets) {
      expect(getOverlayWidgetPlacement(widget.type)).not.toBe(undef);
    }
    const ids = layout.widgets.map((widget) => widget.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Saved geometry rules leave a factory layout exactly as defined.
    expect(normaliseLayout(layout)).toEqual(layout);
  });

  it('gives Piloting only the at-a-glance instruments', () => {
    expect(createPilotingOverlayLayout('Piloting').widgets.map((widget) => widget.type)).toEqual([
      OverlayWidgetType.connectionStatus,
      OverlayWidgetType.recording,
      OverlayWidgetType.autoStabilization,
      OverlayWidgetType.depthHold,
      OverlayWidgetType.attitudeScientific,
      OverlayWidgetType.desiredDepth,
      OverlayWidgetType.currentDepth,
      OverlayWidgetType.batteryLevel,
    ]);
  });
});
