import {
  OVERLAY_GRID_COLUMNS,
  OVERLAY_GRID_ROWS,
  OverlayAnchor,
  OverlayWidgetType,
  type OverlayConfig,
  type OverlayLayout,
  type OverlayWidget,
} from '@/stores/overlayTypes';

/** Piloting, the layout with every instrument, keeps the original id so stored configs still point at it. */
export const DEFAULT_OVERLAY_LAYOUT_ID = 'default';
export const VIEWING_OVERLAY_LAYOUT_ID = 'viewing';

type DefaultPlacement = [
  id: string,
  type: OverlayWidgetType,
  column: number,
  row: number,
  columnSpan: number,
  rowSpan: number,
  anchor: OverlayAnchor,
];

/* oxlint-disable no-magic-numbers -- grid coordinates are the data itself */
/**
 * Instruments sit around the edge, leaving the camera centre clear. The readings
 * in the bottom-right corner touch, so they are drawn together as one block.
 */
const DEFAULT_PLACEMENTS: readonly DefaultPlacement[] = [
  ['connection-status', OverlayWidgetType.connectionStatus, 1, 1, 8, 2, OverlayAnchor.topLeft],
  ['recording', OverlayWidgetType.recording, 9, 1, 8, 2, OverlayAnchor.topLeft],
  ['stabilization', OverlayWidgetType.autoStabilization, 1, 22, 3, 3, OverlayAnchor.left],
  ['depth-hold', OverlayWidgetType.depthHold, 1, 25, 3, 3, OverlayAnchor.left],
  ['take-photo', OverlayWidgetType.takePhoto, 1, 28, 3, 3, OverlayAnchor.left],
  ['attitude', OverlayWidgetType.attitudeScientific, 1, 35, 14, 14, OverlayAnchor.bottomLeft],
  ['thruster-rpm-1', OverlayWidgetType.thrusterRpm1, 55, 17, 10, 2, OverlayAnchor.bottomRight],
  ['thruster-rpm-2', OverlayWidgetType.thrusterRpm2, 55, 19, 10, 2, OverlayAnchor.bottomRight],
  ['thruster-rpm-3', OverlayWidgetType.thrusterRpm3, 55, 21, 10, 2, OverlayAnchor.bottomRight],
  ['thruster-rpm-4', OverlayWidgetType.thrusterRpm4, 55, 23, 10, 2, OverlayAnchor.bottomRight],
  ['thruster-rpm-5', OverlayWidgetType.thrusterRpm5, 55, 25, 10, 2, OverlayAnchor.bottomRight],
  ['thruster-rpm-6', OverlayWidgetType.thrusterRpm6, 55, 27, 10, 2, OverlayAnchor.bottomRight],
  ['thruster-rpm-7', OverlayWidgetType.thrusterRpm7, 55, 29, 10, 2, OverlayAnchor.bottomRight],
  ['thruster-rpm-8', OverlayWidgetType.thrusterRpm8, 55, 31, 10, 2, OverlayAnchor.bottomRight],
  ['depth', OverlayWidgetType.currentDepth, 37, 47, 10, 2, OverlayAnchor.bottomRight],
  ['target-depth', OverlayWidgetType.desiredDepth, 37, 45, 10, 2, OverlayAnchor.bottomRight],
  [
    'water-temperature',
    OverlayWidgetType.waterTemperature,
    47,
    45,
    10,
    2,
    OverlayAnchor.bottomRight,
  ],
  [
    'electronics-temperature',
    OverlayWidgetType.electronicsTemperature,
    47,
    47,
    10,
    2,
    OverlayAnchor.bottomRight,
  ],
  ['current-draw', OverlayWidgetType.currentDraw, 57, 45, 8, 2, OverlayAnchor.bottomRight],
  ['battery', OverlayWidgetType.batteryLevel, 57, 47, 8, 2, OverlayAnchor.bottomRight],
  ['work', OverlayWidgetType.workIndicator, 1, 33, 8, 2, OverlayAnchor.right],
];

/**
 * For watching rather than flying: the link, recording, battery and depth, tucked
 * into the corners so the picture stays clear.
 */
const VIEWING_PLACEMENTS: readonly DefaultPlacement[] = [
  ['connection-status', OverlayWidgetType.connectionStatus, 1, 1, 8, 2, OverlayAnchor.topLeft],
  ['recording', OverlayWidgetType.recording, 9, 1, 8, 2, OverlayAnchor.topLeft],
  ['depth', OverlayWidgetType.currentDepth, 47, 47, 10, 2, OverlayAnchor.bottomRight],
  ['battery', OverlayWidgetType.batteryLevel, 57, 47, 8, 2, OverlayAnchor.bottomRight],
];
/* oxlint-enable no-magic-numbers */

const toWidget = ([
  id,
  type,
  column,
  row,
  columnSpan,
  rowSpan,
  anchor,
]: DefaultPlacement): OverlayWidget => ({
  id,
  type,
  column,
  row,
  columnSpan,
  rowSpan,
  anchor,
  options: {},
});

const createLayout = (
  id: string,
  name: string,
  placements: readonly DefaultPlacement[],
): OverlayLayout => ({
  id,
  name,
  columns: OVERLAY_GRID_COLUMNS,
  rows: OVERLAY_GRID_ROWS,
  widgets: placements.map((placement) => toWidget(placement)),
});

export const createDefaultOverlayLayout = (name: string): OverlayLayout =>
  createLayout(DEFAULT_OVERLAY_LAYOUT_ID, name, DEFAULT_PLACEMENTS);

export const createViewingOverlayLayout = (name: string): OverlayLayout =>
  createLayout(VIEWING_OVERLAY_LAYOUT_ID, name, VIEWING_PLACEMENTS);

export type OverlayPresetNames = { piloting: string; viewing: string };

/** Factory layouts, by id, so a missing one can be added and a stored one reset to its own. */
export const createOverlayPresets = (names: OverlayPresetNames): OverlayLayout[] => [
  createDefaultOverlayLayout(names.piloting),
  createViewingOverlayLayout(names.viewing),
];

export const createDefaultOverlayConfig = (names: OverlayPresetNames): OverlayConfig => ({
  activeLayoutId: DEFAULT_OVERLAY_LAYOUT_ID,
  layouts: createOverlayPresets(names),
});
