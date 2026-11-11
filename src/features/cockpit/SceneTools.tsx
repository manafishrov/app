import type { Component } from 'solid-js';

import { Button, buttonVariants } from '@manafishrov/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
} from '@manafishrov/ui/popover';
import { Link } from '@tanstack/solid-router';
import { Portal } from 'solid-js/web';
import LayersIcon from '~icons/material-symbols/layers-outline';

import { MessageHistory } from '@/features/feedback/MessageHistory';
import { LayoutPicker } from '@/features/overlay/LayoutPicker';
import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';

import { KeyboardReference } from './KeyboardReference';

type SceneToolsProps = { details: boolean; toggle: () => void };
const SceneActions: Component<SceneToolsProps & { close: () => void }> = (props) => (
  <>
    <Button
      variant='ghost'
      size='sm'
      aria-pressed={props.details}
      onClick={() => {
        props.toggle();
        props.close();
      }}
    >
      {props.details ? m.cockpit_hide_instruments() : m.cockpit_show_instruments()}
    </Button>
    <Link
      class={buttonVariants({ variant: 'ghost', size: 'sm' })}
      to='/settings/appearance'
      title={m.cockpit_customize_instruments()}
      onClick={props.close}
    >
      {m.cockpit_edit_layouts()}
    </Link>
  </>
);
/** A chosen layout should be visible straight away, even with widgets hidden. */
const SceneLayoutPicker: Component<SceneToolsProps> = (props) => (
  <LayoutPicker
    onSelect={() => {
      if (!props.details) {
        props.toggle();
      }
    }}
  />
);
const CompactSceneMenu: Component<SceneToolsProps> = (props) => {
  const [open, setOpen] = createSignal(false);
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
            variant='ghost'
            size='icon'
            class='scene-tools-trigger cockpit-surface'
            aria-label={m.cockpit_view_options()}
            title={m.cockpit_view_options()}
          >
            <LayersIcon aria-hidden='true' />
          </Button>
        )}
      />
      <Portal>
        <PopoverPositioner>
          <PopoverContent class='scene-options w-56 max-w-[calc(100vw-1.5rem)]'>
            <PopoverTitle class='sr-only'>{m.cockpit_view_options()}</PopoverTitle>
            <SceneLayoutPicker details={props.details} toggle={props.toggle} />
            <div class='scene-options-actions'>
              <MessageHistory compact />
              <Show when={!isMobile}>
                <KeyboardReference />
              </Show>
              <SceneActions
                details={props.details}
                toggle={props.toggle}
                close={() => {
                  setOpen(false);
                }}
              />
            </div>
          </PopoverContent>
        </PopoverPositioner>
      </Portal>
    </Popover>
  );
};
export const SceneTools: Component<SceneToolsProps> = (props) => (
  <div class='scene-tools'>
    <CompactSceneMenu details={props.details} toggle={props.toggle} />
  </div>
);
