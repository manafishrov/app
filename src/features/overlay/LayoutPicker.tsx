import type { Component } from 'solid-js';

import {
  RadioGroup,
  RadioGroupItem,
  RadioGroupItemControl,
  RadioGroupItemText,
  RadioGroupLabel,
} from '@manafishrov/ui/radio-group';

import * as m from '@/paraglide/messages';
import { getActiveLayout, getLayoutChoices } from '@/stores/overlayLayout';
import { overlayPresets, switchOverlayLayout } from '@/stores/overlayLayoutSelection';
import { getRovOverlay } from '@/stores/rovOverlay';

const [undef] = [] as undefined[];

type LayoutPickerProps = {
  /** Runs when the operator picks a different layout. */
  onSelect?: () => void;
};

const activeId = (): string | null => {
  const active = getActiveLayout(getRovOverlay());
  return active === undef ? null : active.id;
};

/**
 * Stored layouts plus any factory preset not saved yet. Focus sits on the
 * radio's own input, so arrow keys pick a layout instead of piloting.
 */
export const LayoutPicker: Component<LayoutPickerProps> = (props) => {
  const choices = createMemo(() => getLayoutChoices(getRovOverlay(), overlayPresets()));

  return (
    <RadioGroup
      class='layout-picker gap-1'
      value={activeId()}
      onValueChange={(details) => {
        if (details.value === null) {
          return;
        }
        if (props.onSelect !== undef) {
          props.onSelect();
        }
        switchOverlayLayout(details.value);
      }}
    >
      <RadioGroupLabel class='mb-0 text-xs text-muted-foreground'>
        {m.overlay_layout_choice_label()}
      </RadioGroupLabel>
      <div class='flex min-w-0 flex-col'>
        <For each={choices()}>
          {(layout) => (
            <RadioGroupItem value={layout.id} class='min-h-(--hit) min-w-0 cursor-pointer'>
              <RadioGroupItemControl />
              <RadioGroupItemText class='line-clamp-2 min-w-0 break-words' title={layout.name}>
                {layout.name === '' ? m.overlay_layout_untitled() : layout.name}
              </RadioGroupItemText>
            </RadioGroupItem>
          )}
        </For>
      </div>
    </RadioGroup>
  );
};
