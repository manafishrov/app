import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
} from '@manafishrov/ui/popover';
import { Portal } from 'solid-js/web';
import LayersIcon from '~icons/material-symbols/layers-outline';

import { headerButtonSize } from '@/features/header/buttonSize';
import { LayoutPicker } from '@/features/overlay/LayoutPicker';
import * as m from '@/paraglide/messages';
import { instrumentsShown, toggleInstruments } from '@/stores/cockpitView';

const InstrumentsToggle: Component<{ close: () => void }> = (props) => (
  <Button
    variant='ghost'
    size='sm'
    aria-pressed={instrumentsShown()}
    onClick={() => {
      toggleInstruments();
      props.close();
    }}
  >
    {instrumentsShown() ? m.cockpit_hide_instruments() : m.cockpit_show_instruments()}
  </Button>
);
/** A chosen layout should be visible straight away, even with widgets hidden. */
const SceneLayoutPicker: Component = () => (
  <LayoutPicker
    onSelect={() => {
      if (!instrumentsShown()) {
        toggleInstruments();
      }
    }}
  />
);
const SceneOptions: Component<{ close: () => void }> = (props) => (
  <PopoverContent class='scene-options w-56 max-w-[calc(100vw-1.5rem)]'>
    <PopoverTitle class='sr-only'>{m.cockpit_view_options()}</PopoverTitle>
    <SceneLayoutPicker />
    <div class='scene-options-actions'>
      <InstrumentsToggle close={props.close} />
    </div>
  </PopoverContent>
);
/** One more action beside the others: labelled in the title bar, an icon in the touch toolbar. */
export const SceneTools: Component = () => {
  const [open, setOpen] = createSignal(false);
  const close = (): boolean => setOpen(false);
  return (
    <Popover
      open={open()}
      onOpenChange={(details) => {
        setOpen(details.open);
      }}
      positioning={{ placement: 'bottom-end' }}
    >
      <PopoverTrigger
        asChild={(trigger) => (
          <Button
            {...trigger()}
            variant='outline'
            size={headerButtonSize}
            class='header-action'
            aria-label={m.cockpit_view()}
            title={m.cockpit_view_options()}
          >
            <LayersIcon aria-hidden='true' />
            <span>{m.cockpit_view()}</span>
          </Button>
        )}
      />
      <Portal>
        <PopoverPositioner>
          <SceneOptions close={close} />
        </PopoverPositioner>
      </Portal>
    </Popover>
  );
};
