import type { Component, ComponentProps, JSXElement } from 'solid-js';

import { cn } from '@manafishrov/ui';

export type MeasurementProps = Omit<ComponentProps<'div'>, 'children'> & {
  label: JSXElement;
  value: JSXElement;
  unit?: string;
  emphasis?: 'primary' | 'target' | 'secondary' | 'tertiary';
  state?: 'ready' | 'stale' | 'unavailable' | 'empty' | 'failed';
};

/** A reading's presentation only. Callers own formatting, state and layout. */
export const Measurement: Component<MeasurementProps> = (props) => {
  const [local, others] = splitProps(props, [
    'class',
    'label',
    'value',
    'unit',
    'emphasis',
    'state',
  ]);
  return (
    <div
      data-slot='measurement'
      data-emphasis={local.emphasis ?? 'secondary'}
      data-state={local.state ?? 'ready'}
      class={cn('measurement', local.class)}
      {...others}
    >
      <span data-slot='measurement-label' class='measurement-label'>
        {local.label}
      </span>
      <span class='measurement-quantity'>
        <span data-slot='measurement-value' class='measurement-value'>
          {local.value}
        </span>
        <Show when={local.unit}>
          <span data-slot='measurement-unit' class='measurement-unit'>
            {local.unit}
          </span>
        </Show>
      </span>
    </div>
  );
};
