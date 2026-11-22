/**
 * Pure operations over an overlay layout.
 *
 * Kept free of any Solid or feature imports so the editor can apply them to a
 * local draft and the config store can persist the result unchanged.
 */

import {
  OVERLAY_GRID_COLUMNS,
  OVERLAY_GRID_ROWS,
  type OverlayConfig,
  type OverlayLayout,
  type OverlayWidget,
  type OverlayWidgetType,
} from '@/stores/overlayTypes';

import { fitWidgetSize } from './overlayWidgetSizes';

const [undef] = [] as undefined[];

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

export const getActiveLayout = (overlay: OverlayConfig): OverlayLayout | undefined =>
  overlay.layouts.find((layout) => layout.id === overlay.activeLayoutId) ?? overlay.layouts[0];

/**
 * Every stored layout, in stored order, then any factory preset the user has
 * not saved yet. A stored layout always wins over the preset with its id, so
 * choosing it never replaces the user's edits.
 */
export const getLayoutChoices = (
  overlay: OverlayConfig,
  presets: readonly OverlayLayout[],
): OverlayLayout[] => [
  ...overlay.layouts,
  ...presets.filter((preset) => !overlay.layouts.some((layout) => layout.id === preset.id)),
];

/**
 * Activates a layout, adding the factory preset once if it is not stored yet.
 * Stored layouts are passed through untouched. Undefined when the id is
 * unknown or already active.
 */
export const selectLayout = (
  overlay: OverlayConfig,
  layoutId: string,
  presets: readonly OverlayLayout[],
): OverlayConfig | undefined => {
  const active = getActiveLayout(overlay);
  if (active !== undef && active.id === layoutId) {
    return undef;
  }
  if (overlay.layouts.some((layout) => layout.id === layoutId)) {
    return { ...overlay, activeLayoutId: layoutId };
  }
  const preset = presets.find((layout) => layout.id === layoutId);
  return preset === undef
    ? undef
    : { activeLayoutId: layoutId, layouts: [...overlay.layouts, preset] };
};

/** An id no stored layout or preset uses yet. */
const freeLayoutId = (taken: readonly string[]): string => {
  let number = 1;
  while (taken.includes(`layout-${number}`)) {
    number += 1;
  }
  return `layout-${number}`;
};

/**
 * Adds a copy of `source`, which carries the new name, and makes it active. Factory presets
 * that are not stored yet stay offered, so their ids are never reused.
 */
export const addLayout = (
  overlay: OverlayConfig,
  source: OverlayLayout & { name: string },
  presets: readonly OverlayLayout[],
): OverlayConfig => {
  const id = freeLayoutId([...overlay.layouts, ...presets].map((layout) => layout.id));
  return {
    activeLayoutId: id,
    layouts: [
      ...overlay.layouts,
      {
        ...source,
        id,
        // Copied by hand: the source may be a store proxy, which cannot be cloned.
        widgets: source.widgets.map((widget) => ({ ...widget, options: { ...widget.options } })),
      },
    ],
  };
};

export const renameLayout = (
  overlay: OverlayConfig,
  layoutId: string,
  name: string,
): OverlayConfig => ({
  ...overlay,
  layouts: overlay.layouts.map((layout) => (layout.id === layoutId ? { ...layout, name } : layout)),
});

/** Removes a layout. If it was the active one, the first layout left takes over. */
export const removeLayout = (overlay: OverlayConfig, layoutId: string): OverlayConfig => {
  const layouts = overlay.layouts.filter((layout) => layout.id !== layoutId);
  const [first] = layouts;
  return {
    activeLayoutId:
      overlay.activeLayoutId === layoutId && first !== undef ? first.id : overlay.activeLayoutId,
    layouts,
  };
};

/**
 * The factory placement a layout resets to: its own preset, or the full one
 * (`fallback`) for a layout the user created. Keeps the layout's id and name.
 */
export const resetLayout = (
  layout: OverlayLayout,
  presets: readonly OverlayLayout[],
  fallback: OverlayLayout,
): OverlayLayout => ({
  ...(presets.find((preset) => preset.id === layout.id) ?? fallback),
  id: layout.id,
  name: layout.name,
});

/** Keep a widget's rectangle fully inside the grid. */
export const clampWidget = (widget: OverlayWidget, layout: OverlayLayout): OverlayWidget => {
  const columnSpan = clamp(widget.columnSpan, 1, layout.columns);
  const rowSpan = clamp(widget.rowSpan, 1, layout.rows);

  return {
    ...widget,
    columnSpan,
    rowSpan,
    column: clamp(widget.column, 1, layout.columns - columnSpan + 1),
    row: clamp(widget.row, 1, layout.rows - rowSpan + 1),
  };
};

const mapWidget = (
  layout: OverlayLayout,
  widgetId: string,
  transform: (widget: OverlayWidget) => OverlayWidget,
): OverlayLayout => ({
  ...layout,
  widgets: layout.widgets.map((widget) =>
    widget.id === widgetId ? clampWidget(transform(widget), layout) : widget,
  ),
});

export type GridCell = { column: number; row: number };
export type GridSpan = { columnSpan: number; rowSpan: number };

export const moveWidget = (
  layout: OverlayLayout,
  widgetId: string,
  cell: GridCell,
): OverlayLayout => mapWidget(layout, widgetId, (widget) => ({ ...widget, ...cell }));

export const resizeWidget = (
  layout: OverlayLayout,
  widgetId: string,
  span: GridSpan,
): OverlayLayout => mapWidget(layout, widgetId, (widget) => ({ ...widget, ...span }));

export const updateWidget = (
  layout: OverlayLayout,
  widgetId: string,
  patch: Partial<Omit<OverlayWidget, 'id' | 'type'>>,
): OverlayLayout => mapWidget(layout, widgetId, (widget) => ({ ...widget, ...patch }));

export const removeWidget = (layout: OverlayLayout, widgetId: string): OverlayLayout => ({
  ...layout,
  widgets: layout.widgets.filter((widget) => widget.id !== widgetId),
});

/** Unique instance id, so the same widget type can be placed more than once. */
export const createWidgetId = (type: OverlayWidgetType, layout: OverlayLayout): string => {
  const taken = new Set(layout.widgets.map((widget) => widget.id));
  if (!taken.has(type)) {
    return type;
  }

  let suffix = 2;
  while (taken.has(`${type}-${suffix}`)) {
    suffix += 1;
  }
  return `${type}-${suffix}`;
};

type GridRect = Pick<OverlayWidget, 'column' | 'row' | 'columnSpan' | 'rowSpan'>;

const overlaps = (first: GridRect, second: GridRect): boolean =>
  first.column < second.column + second.columnSpan &&
  second.column < first.column + first.columnSpan &&
  first.row < second.row + second.rowSpan &&
  second.row < first.row + first.rowSpan;

/**
 * First cell, scanning row by row, where the widget would not overlap anything
 * already placed. Falls back to the top-left corner when the grid is full;
 * overlap is allowed, so this is a convenience, not a constraint.
 */
export const findFreeCell = (layout: OverlayLayout, span: GridSpan): GridCell => {
  const { columnSpan, rowSpan } = span;

  for (let row = 1; row <= layout.rows - rowSpan + 1; row += 1) {
    for (let column = 1; column <= layout.columns - columnSpan + 1; column += 1) {
      const candidate: GridRect = { column, row, columnSpan, rowSpan };
      if (!layout.widgets.some((widget) => overlaps(candidate, widget))) {
        return { column, row };
      }
    }
  }
  return { column: 1, row: 1 };
};

/** Cell nearest the widget's own where it overlaps nothing else; its own cell when none is free. */
const nearestFreeCell = (widget: OverlayWidget, others: readonly OverlayWidget[]): GridCell => {
  let nearest: GridCell = { column: widget.column, row: widget.row };
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (let row = 1; row <= OVERLAY_GRID_ROWS - widget.rowSpan + 1; row += 1) {
    for (let column = 1; column <= OVERLAY_GRID_COLUMNS - widget.columnSpan + 1; column += 1) {
      const distance = Math.abs(column - widget.column) + Math.abs(row - widget.row);
      const candidate: GridRect = { ...widget, column, row };
      if (distance < nearestDistance && !others.some((other) => overlaps(candidate, other))) {
        nearest = { column, row };
        nearestDistance = distance;
      }
    }
  }
  return nearest;
};

/**
 * Fitting a saved widget to its supported sizes can grow it into a neighbour,
 * such as a vertical bar saved in a landscape footprint. Move it aside instead
 * of introducing an overlap the user never made.
 */
const separateRefitWidgets = (
  widgets: OverlayWidget[],
  saved: ReadonlyMap<string, OverlayWidget>,
): OverlayWidget[] => {
  for (const [index, widget] of widgets.entries()) {
    const before = saved.get(widget.id);
    const others = widgets.filter((_, otherIndex) => otherIndex !== index);
    const refit =
      before !== undef &&
      before.type === widget.type &&
      (before.columnSpan !== widget.columnSpan || before.rowSpan !== widget.rowSpan);
    // Both may have grown, so an overlap is new unless their saved rectangles already met.
    const newlyOverlaps = (other: OverlayWidget): boolean =>
      overlaps(widget, other) && !overlaps(before ?? widget, saved.get(other.id) ?? other);
    if (refit && others.some((other) => newlyOverlaps(other))) {
      widgets[index] = { ...widget, ...nearestFreeCell(widget, others) };
    }
  }
  return widgets;
};

export const addWidget = (layout: OverlayLayout, widget: OverlayWidget): OverlayLayout => ({
  ...layout,
  widgets: [...layout.widgets, clampWidget(widget, layout)],
});

export const replaceLayout = (overlay: OverlayConfig, layout: OverlayLayout): OverlayConfig => ({
  ...overlay,
  layouts: overlay.layouts.map((existing) => (existing.id === layout.id ? layout : existing)),
});

/** ROV controls for features that no longer exist. Older firmware still lists them. */
export const removedCapabilityIds: ReadonlySet<string> = new Set([
  'rov.regulatorAutoTuning.start',
  'rov.regulatorAutoTuning.cancel',
]);

const isRemovedWidget = (widget: OverlayWidget): boolean =>
  widget.options.sourceId !== undef && removedCapabilityIds.has(widget.options.sourceId);

/** Keep placements and display-specific footprints inside the current grid. */
export const normaliseLayout = (layout: OverlayLayout): OverlayLayout => {
  const current = { ...layout, columns: OVERLAY_GRID_COLUMNS, rows: OVERLAY_GRID_ROWS };
  const kept = layout.widgets.filter((widget) => !isRemovedWidget(widget));
  const saved = new Map(kept.map((widget) => [widget.id, clampWidget(widget, current)] as const));
  const widgets = kept.map((widget) => clampWidget(fitWidgetSize(widget), current));
  return { ...current, widgets: separateRefitWidgets(widgets, saved) };
};
