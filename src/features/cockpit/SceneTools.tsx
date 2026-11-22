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
import { headerButtonSize } from '@/features/header/buttonSize';
import { LayoutPicker } from '@/features/overlay/LayoutPicker';
import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { instrumentsShown, toggleInstruments } from '@/stores/cockpitView';

import { KeyboardReference } from './KeyboardReference';

/** `titleBar` styles the trigger as a title bar action instead of a floating scene button. */
type SceneToolsProps = { titleBar?: boolean };
const SceneActions: Component<{ close: () => void }> = (props) => (
  <>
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
    <Link
      class={buttonVariants({ variant: 'ghost', size: 'sm' })}
      to='/settings/rov/view'
      title={m.cockpit_customize_instruments()}
      onClick={props.close}
    >
      {m.cockpit_edit_layouts()}
    </Link>
  </>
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
      <SceneActions close={props.close} />
    </div>
    {/* Reference panels are looked up now and then, so they share one quiet row. */}
    <div class='scene-options-footer'>
      <MessageHistory compact />
      <Show when={!isMobile}>
        <KeyboardReference />
      </Show>
    </div>
  </PopoverContent>
);
/** In the title bar the menu is a labelled action; over the scene, an icon button. */
const CompactSceneMenu: Component<{ titleBar: boolean }> = (props) => {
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
          <Show
            when={props.titleBar}
            fallback={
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
            }
          >
            <Button
              {...trigger()}
              variant='outline'
              size={headerButtonSize}
              class='header-action'
              title={m.cockpit_view_options()}
            >
              <LayersIcon aria-hidden='true' />
              <span>{m.cockpit_view()}</span>
            </Button>
          </Show>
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
export const SceneTools: Component<SceneToolsProps> = (props) => (
  <div class='scene-tools'>
    <CompactSceneMenu titleBar={props.titleBar === true} />
  </div>
);
