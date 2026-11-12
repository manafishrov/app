import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import DeleteIcon from '~icons/material-symbols/delete';

import type { GridSpan } from '@/stores/overlayLayout';
import type { OverlayWidget, OverlayWidgetOptions } from '@/stores/overlayTypes';

import { getOverlayWidgetDefinition } from '@/features/overlay/widgets/Registry';
import * as m from '@/paraglide/messages';
import { getWidgetSizes, type WidgetSize, type WidgetSizeName } from '@/stores/overlayWidgetSizes';

import { CapabilityOptions } from './CapabilityOptions';

const [undef] = [] as undefined[];

type WidgetInspectorProps = {
  widget: OverlayWidget;
  onSpanChange: (span: GridSpan) => void;
  onRemove: () => void;
  onOptionsChange: (options: OverlayWidgetOptions) => void;
};

const RemoveWidgetButton: Component<{ onRemove: () => void }> = (props) => (
  <Button
    type='button'
    variant='ghost'
    size='sm'
    class='shrink-0'
    title={m.overlay_layout_remove_widget()}
    aria-label={m.overlay_layout_remove_widget()}
    onClick={props.onRemove}
  >
    <DeleteIcon class='size-4' />
    <span class='hidden sm:inline'>{m.overlay_layout_remove_widget()}</span>
  </Button>
);

const SIZE_LABELS: Record<WidgetSizeName, () => string> = {
  small: m.overlay_layout_size_small,
  medium: m.overlay_layout_size_medium,
  large: m.overlay_layout_size_large,
};

const WidgetSizes: Component<{
  widget: OverlayWidget;
  sizes: readonly WidgetSize[];
  onSpanChange: (span: GridSpan) => void;
}> = (props) => (
  <div class='flex flex-wrap gap-1.5' role='group' aria-label={m.overlay_layout_size_title()}>
    <For each={props.sizes}>
      {(size) => (
        <Button
          type='button'
          size='sm'
          variant={
            props.widget.columnSpan === size.columns && props.widget.rowSpan === size.rows
              ? 'default'
              : 'outline'
          }
          aria-pressed={
            props.widget.columnSpan === size.columns && props.widget.rowSpan === size.rows
          }
          onClick={() => {
            props.onSpanChange({ columnSpan: size.columns, rowSpan: size.rows });
          }}
        >
          {SIZE_LABELS[size.name]()}
        </Button>
      )}
    </For>
  </div>
);

const WidgetInspector: Component<WidgetInspectorProps> = (props) => {
  const definition = createMemo(() => getOverlayWidgetDefinition(props.widget.type));

  const label = (): string => {
    const found = definition();
    return props.widget.options.label ?? (found === undef ? props.widget.type : found.label());
  };
  const sizes = (): readonly WidgetSize[] => getWidgetSizes(props.widget);

  return (
    <section class='flex w-full flex-col gap-2' aria-label={label()}>
      <div class='flex min-h-8 items-center justify-between gap-3'>
        <span class='text-sm font-medium'>{label()}</span>
        <RemoveWidgetButton onRemove={props.onRemove} />
      </div>

      <Show when={sizes().length > 1}>
        <WidgetSizes widget={props.widget} sizes={sizes()} onSpanChange={props.onSpanChange} />
      </Show>
      <Show when={props.widget.type === 'capability'}>
        <CapabilityOptions widget={props.widget} onChange={props.onOptionsChange} />
      </Show>
    </section>
  );
};

export { WidgetInspector };
