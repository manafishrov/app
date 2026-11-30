import type { Accessor, Setter } from 'solid-js';

import { createStore, reconcile, unwrap } from 'solid-js/store';

import type {
  OverlayLayout,
  OverlayWidget,
  OverlayWidgetOptions,
  OverlayWidgetType,
} from '@/stores/overlayTypes';

import { sizedPlacement } from '@/features/overlay/widgets/definitions';
import { getOverlayWidgetDefinition } from '@/features/overlay/widgets/Registry';
import { logError } from '@/lib/log';
import { createDefaultOverlayLayout } from '@/stores/overlayDefaults';
import {
  addWidget,
  createWidgetId,
  findFreeCell,
  getActiveLayout,
  moveWidget,
  normaliseLayout,
  removeWidget,
  replaceLayout,
  resetLayout,
  resizeWidget,
  updateWidget,
  type GridCell,
  type GridSpan,
} from '@/stores/overlayLayout';
import { overlayPresets } from '@/stores/overlayLayoutSelection';
import { fitWidgetSize } from '@/stores/overlayWidgetSizes';
import { getRovOverlay } from '@/stores/rovOverlay';
import { setRovConfig } from '@/tauri/rovConfig';

const [undef] = [] as undefined[];

/** Builds a new widget of this type on the first free cell it fits. */
const buildWidget = (
  layout: OverlayLayout,
  type: OverlayWidgetType,
  options?: OverlayWidgetOptions,
): OverlayWidget | undefined => {
  const definition = getOverlayWidgetDefinition(type);
  if (definition === undef) {
    return undef;
  }

  const widgetOptions = { ...definition.defaultOptions, ...options };
  const placement = sizedPlacement(definition, type, widgetOptions);
  const span = {
    columnSpan: placement.defaultColumnSpan,
    rowSpan: placement.defaultRowSpan,
  };

  return {
    id: createWidgetId(type, layout),
    type,
    ...findFreeCell(layout, span),
    ...span,
    anchor: definition.defaultAnchor,
    options: widgetOptions,
  };
};

type DraftContext = {
  current: () => OverlayLayout;
  apply: (next: OverlayLayout, commit: boolean) => void;
  selectedWidget: Accessor<OverlayWidget | undefined>;
  setSelectedId: Setter<string | undefined>;
};

export type LayoutDraft = {
  layout: OverlayLayout;
  selectedId: Accessor<string | undefined>;
  setSelectedId: Setter<string | undefined>;
  selectedWidget: Accessor<OverlayWidget | undefined>;
  /** Drag-time update; not saved to the ROV until `commit`. */
  moveTo: (widgetId: string, cell: GridCell) => void;
  commit: () => void;
  add: (type: OverlayWidgetType, options?: OverlayWidgetOptions) => void;
  patchSelected: (patch: Partial<Omit<OverlayWidget, 'id' | 'type'>>) => void;
  resizeSelected: (span: GridSpan) => void;
  removeSelected: () => void;
  remove: (widgetId: string) => void;
  nudgeSelected: (delta: GridCell) => void;
  reset: () => void;
};

type DraftOperations = Omit<
  LayoutDraft,
  'layout' | 'selectedId' | 'setSelectedId' | 'selectedWidget'
>;

/** Applies a transform to the selected widget, if there is one. */
const editSelected =
  (context: DraftContext) =>
  (transform: (widget: OverlayWidget) => OverlayLayout): void => {
    const widget = context.selectedWidget();
    if (widget !== undef) {
      context.apply(transform(widget), true);
    }
  };

type PlacementOperations = Pick<DraftOperations, 'moveTo' | 'commit' | 'add' | 'reset'>;
type SelectionOperations = Omit<DraftOperations, keyof PlacementOperations>;

const createPlacementOperations = (context: DraftContext): PlacementOperations => {
  const { current, apply } = context;

  return {
    moveTo: (widgetId, cell): void => {
      apply(moveWidget(current(), widgetId, cell), false);
    },

    commit: (): void => {
      apply(current(), true);
    },

    add: (type, options): void => {
      const widget = buildWidget(current(), type, options);
      if (widget === undef) {
        return;
      }
      apply(addWidget(current(), widget), true);
      context.setSelectedId(widget.id);
    },

    reset: (): void => {
      // A factory layout returns to its own preset; one the user made returns to the full one.
      apply(resetLayout(current(), overlayPresets(), createDefaultOverlayLayout('')), true);
      context.setSelectedId(undef);
    },
  };
};

const createSelectionOperations = (context: DraftContext): SelectionOperations => {
  const { current } = context;
  const edit = editSelected(context);

  return {
    patchSelected: (patch): void => {
      // A capability's sizes follow its display, so re-fit after an options change.
      edit((widget) => {
        const fitted = fitWidgetSize({ ...widget, ...patch });
        return updateWidget(current(), widget.id, {
          ...patch,
          columnSpan: fitted.columnSpan,
          rowSpan: fitted.rowSpan,
        });
      });
    },

    resizeSelected: (span): void => {
      edit((widget) => resizeWidget(current(), widget.id, span));
    },

    remove: (widgetId): void => {
      context.apply(removeWidget(current(), widgetId), true);
      context.setSelectedId(undef);
    },

    removeSelected: (): void => {
      edit((widget) => removeWidget(current(), widget.id));
      context.setSelectedId(undef);
    },

    nudgeSelected: (delta): void => {
      edit((widget) =>
        moveWidget(current(), widget.id, {
          column: widget.column + delta.column,
          row: widget.row + delta.row,
        }),
      );
    },
  };
};

/** Widget ids repeat across layouts, so a selection must not follow a switch. */
const clearSelectionOnSwitch = (setSelectedId: Setter<string | undefined>): void => {
  createEffect(
    on(
      () => {
        const active = getActiveLayout(getRovOverlay());
        return active === undef ? undef : active.id;
      },
      () => {
        setSelectedId(undef);
      },
      { defer: true },
    ),
  );
};

/** Saves layouts to the ROV and counts the saves it has not confirmed yet. */
const createLayoutSaver = (): {
  pendingSaves: Accessor<number>;
  persist: (layout: OverlayLayout) => void;
} => {
  const [pendingSaves, setPendingSaves] = createSignal(0);
  const persist = (layout: OverlayLayout): void => {
    setPendingSaves((count) => count + 1);
    setRovConfig({ overlay: replaceLayout(getRovOverlay(), layout) })
      .catch((error: unknown) => {
        logError('Failed to save overlay layout:', error);
      })
      .finally(() => {
        setPendingSaves((count) => count - 1);
      });
  };
  return { pendingSaves, persist };
};

/**
 * Editable copy of the stored overlay layout.
 *
 * Mutations land on the draft first and are persisted on commit, so a drag does
 * not write to the ROV on every pointer move. While saves are in flight the
 * draft ignores the ROV's echoes of earlier saves, then settles on whatever the
 * ROV confirmed last.
 */
export const createLayoutDraft = (): LayoutDraft => {
  const [draft, setDraft] = createStore<{ layout: OverlayLayout }>({
    layout: createDefaultOverlayLayout(''),
  });
  const [selectedId, setSelectedId] = createSignal<string>();
  const { pendingSaves, persist } = createLayoutSaver();

  createEffect(() => {
    const active = getActiveLayout(getRovOverlay());
    if (pendingSaves() === 0 && active !== undef) {
      setDraft('layout', reconcile(normaliseLayout(active)));
    }
  });

  clearSelectionOnSwitch(setSelectedId);

  const selectedWidget = createMemo(() => {
    const id = selectedId();
    return id === undef ? undef : draft.layout.widgets.find((widget) => widget.id === id);
  });

  const context: DraftContext = {
    current: () => unwrap(draft.layout),
    apply: (next, commit) => {
      setDraft('layout', reconcile(next));
      if (commit) {
        persist(next);
      }
    },
    selectedWidget,
    setSelectedId,
  };

  return {
    get layout(): OverlayLayout {
      return draft.layout;
    },
    selectedId,
    setSelectedId,
    selectedWidget,
    ...createPlacementOperations(context),
    ...createSelectionOperations(context),
  };
};
