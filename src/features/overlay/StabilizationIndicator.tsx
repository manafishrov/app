import type { Component } from 'solid-js';

import { Toggle } from '@manafishrov/ui/toggle';
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipPositioner,
  TooltipTrigger,
} from '@manafishrov/ui/tooltip';
import { Portal } from 'solid-js/web';

import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';
import { rovStatusStore } from '@/stores/rovStatus';
import { playConfirmHaptic } from '@/tauri/gamepad';
import { toggleAutoStabilization, toggleDepthHold } from '@/tauri/stabilization';

import { useOverlayContentVisible } from './OverlayPreview';

type OverlayToggleProps = {
  active: boolean;
  label: string;
  shortLabel: string;
  onToggle: () => void;
};

const handleToggleError = (): void => {
  // Silently ignore toggle errors (command failure is expected if not connected)
};

/** The labelled overlay control: stabilization, depth hold and photos. */
const OverlayToggle: Component<OverlayToggleProps> = (props) => (
  <Tooltip positioning={{ placement: 'right' }}>
    <TooltipTrigger
      asChild={(tooltipProps) => (
        <Toggle
          {...tooltipProps()}
          size='sm'
          variant='outline'
          pressed={props.active}
          aria-label={props.label}
          onPressedChange={() => {
            props.onToggle();
          }}
          onClick={(event: MouseEvent) => {
            if (event.currentTarget instanceof HTMLElement) {
              event.currentTarget.blur();
            }
          }}
          class='overlay-control'
          tabindex={-1}
        >
          <span class='overlay-lamp' aria-hidden='true' />
          <span class='overlay-mode-label' aria-hidden='true'>
            {props.shortLabel}
          </span>
        </Toggle>
      )}
    />
    <Portal>
      <TooltipPositioner>
        <TooltipContent>
          <span>{props.label}</span>
          <TooltipArrow />
        </TooltipContent>
      </TooltipPositioner>
    </Portal>
  </Tooltip>
);

const StabilizationIndicator: Component<{ depthHold: boolean }> = (props) => {
  const isVisible = useOverlayContentVisible();

  return (
    <div class={isVisible() ? 'overlay-surface overlay-controls pointer-events-auto' : 'hidden'}>
      <Show when={!props.depthHold}>
        <OverlayToggle
          active={rovStatusStore.autoStabilization}
          label={m.controls_stabilization_stabilization()}
          shortLabel={m.overlay_stabilization_short()}
          onToggle={() => {
            playConfirmHaptic(configStore.selectedGamepadId);
            toggleAutoStabilization().catch(handleToggleError);
          }}
        />
      </Show>
      <Show when={props.depthHold}>
        <OverlayToggle
          active={rovStatusStore.depthHold}
          label={m.controls_stabilization_depth_hold()}
          shortLabel={m.overlay_depth_hold_short()}
          onToggle={() => {
            playConfirmHaptic(configStore.selectedGamepadId);
            toggleDepthHold().catch(handleToggleError);
          }}
        />
      </Show>
    </div>
  );
};

export { OverlayToggle, StabilizationIndicator };
