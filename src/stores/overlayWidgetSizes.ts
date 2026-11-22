import type { OverlayWidget, OverlayWidgetOptions, OverlayWidgetType } from './overlayTypes';

import { capabilityStore } from './capabilities';

export type WidgetFootprint = { columns: number; rows: number };
export type WidgetSizeName = 'small' | 'medium' | 'large';
/** A footprint and the scale its content is drawn at inside it. */
export type WidgetSize = WidgetFootprint & { name: WidgetSizeName; scale: number };
type WidgetSizes = readonly [WidgetSize, WidgetSize, WidgetSize];
type CapabilityDisplay = NonNullable<OverlayWidgetOptions['display']>;

/* oxlint-disable no-magic-numbers -- supported widget footprints */
/** Medium is the reference design. Small keeps an 11px label at about 9.5px, the
 * least that stays legible over video. */
const SCALES: Record<WidgetSizeName, number> = { small: 0.86, medium: 1, large: 1.3 };

const named = (name: WidgetSizeName, [columns, rows]: readonly [number, number]): WidgetSize => ({
  name,
  columns,
  rows,
  scale: SCALES[name],
});
/** Every widget offers the same three sizes, small to large, each a footprint
 * its content fits at that size's scale. */
const sizes = (
  small: readonly [number, number],
  medium: readonly [number, number],
  large: readonly [number, number],
): WidgetSizes => [named('small', small), named('medium', medium), named('large', large)];

/** One line: a label and a value. */
const reading = sizes([8, 2], [10, 2], [13, 3]);
/** One line sized to short content: link, recording and work. */
const pill = sizes([6, 2], [8, 2], [10, 3]);
/** The link delay, with room for four digits: a lamp and up to "9999 ms". */
const link = sizes([8, 2], [9, 2], [12, 3]);
/** An icon and a short value: current and battery. */
const compact = sizes([5, 2], [6, 2], [8, 3]);
/** A square icon button: stabilization, depth hold and the shutter. */
const control = sizes([3, 3], [4, 4], [6, 6]);
/** A pressable action with a label. */
const pressable = sizes([7, 3], [8, 4], [11, 5]);
/** Diagrams follow their cells on the image, so these are shares of the image. */
const attitude = sizes([10, 10], [14, 14], [20, 20]);
const light = sizes([10, 2], [12, 2], [16, 3]);

/** A number list shown as text only fits on the widest line. */
const listText = [named('medium', [48, 2])] as const;

/** Capability widgets take the shape of how they display their source. */
const capabilityDisplaySizes: Record<CapabilityDisplay, WidgetSizes> = {
  text: reading,
  array: sizes([20, 5], [24, 6], [32, 8]),
  badge: light,
  status: light,
  warningYellow: light,
  warningRed: light,
  ping: light,
  bar: sizes([10, 3], [12, 4], [16, 5]),
  verticalBar: sizes([4, 6], [5, 8], [6, 12]),
  button: pressable,
};

export const overlayWidgetSizes: Record<OverlayWidgetType, WidgetSizes> = {
  capability: reading,
  connectionStatus: link,
  recording: pill,
  workIndicator: pill,
  attitudeScientific: attitude,
  attitudeModel3D: attitude,
  attitudeClassic: attitude,
  thrusterRpm1: reading,
  thrusterRpm2: reading,
  thrusterRpm3: reading,
  thrusterRpm4: reading,
  thrusterRpm5: reading,
  thrusterRpm6: reading,
  thrusterRpm7: reading,
  thrusterRpm8: reading,
  autoStabilization: control,
  depthHold: control,
  takePhoto: control,
  currentDepth: reading,
  desiredDepth: reading,
  // A three-letter label and a temperature fit the narrower line.
  waterTemperature: pill,
  electronicsTemperature: pill,
  batteryLevel: compact,
  currentDraw: compact,
};
/* oxlint-enable no-magic-numbers */

const sizesByType = new Map<string, WidgetSizes>(Object.entries(overlayWidgetSizes));
const sizesByDisplay = new Map<string, WidgetSizes>(Object.entries(capabilityDisplaySizes));

const [undef] = [] as undefined[];

const isNumberList = (options: OverlayWidgetOptions | undefined): boolean =>
  options !== undef &&
  capabilityStore.catalog.readings.some(
    (entry) => entry.id === options.sourceId && entry.valueType === 'numberArray',
  );

/** Small, medium and large footprints; capability widgets depend on their display. */
export const getWidgetSizes = (
  widget: Pick<OverlayWidget, 'type'> & { options?: OverlayWidgetOptions },
): readonly WidgetSize[] => {
  const display =
    widget.type === 'capability' && widget.options !== undef ? widget.options.display : undef;
  if (display === 'text' && isNumberList(widget.options)) {
    return listText;
  }
  const byDisplay = display === undef ? undef : sizesByDisplay.get(display);
  return byDisplay ?? sizesByType.get(widget.type) ?? [];
};

/** The size a widget is added at. */
export const defaultWidgetSize = (
  widget: Pick<OverlayWidget, 'type'> & { options?: OverlayWidgetOptions },
): WidgetSize | undefined => getWidgetSizes(widget).find(({ name }) => name === 'medium');

/** The offered size a widget currently has, medium when it has none. */
export const widgetSize = (
  widget: Pick<OverlayWidget, 'type' | 'columnSpan' | 'rowSpan'> & {
    options?: OverlayWidgetOptions;
  },
): WidgetSize | undefined =>
  getWidgetSizes(widget).find(
    (size) => size.columns === widget.columnSpan && size.rows === widget.rowSpan,
  ) ?? defaultWidgetSize(widget);

const sizeDistance = (widget: OverlayWidget, size: WidgetFootprint): number =>
  Math.abs(size.columns - widget.columnSpan) + Math.abs(size.rows - widget.rowSpan);

/** Toggles and lights were once saved as squares that drew at their medium shape. */
const isLegacySquare = (widget: OverlayWidget, offered: readonly WidgetSize[]): boolean =>
  widget.columnSpan === widget.rowSpan && offered.every(({ columns, rows }) => columns !== rows);

const closestSize = (
  widget: OverlayWidget,
  offered: readonly WidgetSize[],
): WidgetSize | undefined => {
  if (isLegacySquare(widget, offered)) {
    return defaultWidgetSize(widget);
  }
  let [closest] = offered;
  for (const option of offered) {
    if (closest === undef || sizeDistance(widget, option) < sizeDistance(widget, closest)) {
      closest = option;
    }
  }
  return closest;
};

/** Restrict a widget to its offered sizes, preferring the smallest on a tie. */
export const fitWidgetSize = (widget: OverlayWidget): OverlayWidget => {
  const offered = getWidgetSizes(widget);
  const closest = closestSize(widget, offered);
  if (
    closest === undef ||
    offered.some((option) => option.columns === widget.columnSpan && option.rows === widget.rowSpan)
  ) {
    return widget;
  }
  return { ...widget, columnSpan: closest.columns, rowSpan: closest.rows };
};
