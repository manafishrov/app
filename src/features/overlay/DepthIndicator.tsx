import type { Component } from 'solid-js';

import { Measurement } from '@manafishrov/ui/measurement';
import EditIcon from '~icons/material-symbols/edit-outline';

import * as m from '@/paraglide/messages';
import { rovTelemetryStore } from '@/stores/rovTelemetry';

import { DesiredDepthPopover } from './DesiredDepthPopover';
import { useOverlayContentVisible } from './OverlayPreview';

const CurrentReading: Component = () => (
  <Measurement
    class='overlay-reading'
    label={m.overlay_depth_current_short()}
    value={rovTelemetryStore.depth.toFixed(1)}
    unit='m'
  />
);

/** The target depth opens the depth hold editor. */
const TargetReading: Component = () => (
  <DesiredDepthPopover class='overlay-reading-action'>
    <Measurement
      class='overlay-reading'
      emphasis='target'
      label={
        <span class='inline-flex items-center gap-1'>
          {m.overlay_depth_target_short()}
          <EditIcon class='size-[1.1em]' aria-hidden='true' />
        </span>
      }
      value={rovTelemetryStore.desiredDepth.toFixed(1)}
      unit='m'
    />
  </DesiredDepthPopover>
);

/** Depth and its target are separate one-line readings, like every other measurement. */
export const DepthIndicator: Component<{ target: boolean }> = (props) => {
  const isVisible = useOverlayContentVisible();
  return (
    <Show when={isVisible()} fallback={<div class='hidden' />}>
      <div class='overlay-surface overlay-readings'>
        <Show when={props.target} fallback={<CurrentReading />}>
          <TargetReading />
        </Show>
      </div>
    </Show>
  );
};
