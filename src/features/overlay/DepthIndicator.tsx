import type { Component } from 'solid-js';

import { Measurement } from '@manafishrov/ui/measurement';
import EditIcon from '~icons/material-symbols/edit-outline';

import * as m from '@/paraglide/messages';
import { rovStatusStore } from '@/stores/rovStatus';
import { rovTelemetryStore } from '@/stores/rovTelemetry';

import { DesiredDepthPopover } from './DesiredDepthPopover';
import { useOverlayContentVisible } from './OverlayPreview';

/** Depth is the cockpit's hero reading. What depth hold is doing sits beneath it,
 * and the whole instrument opens the depth hold editor. */
const DepthInstrument: Component = () => (
  <DesiredDepthPopover class='depth-instrument-action'>
    <span class='overlay-surface depth-instrument'>
      <span class='overlay-label'>{m.overlay_depth_current_short()}</span>
      <span class='depth-instrument-value'>
        {rovTelemetryStore.depth.toFixed(1)}
        <span class='overlay-unit'>m</span>
      </span>
      <span class='depth-instrument-hold' data-holding={rovStatusStore.depthHold}>
        <span class='overlay-mode-dot' aria-hidden='true' />
        {rovStatusStore.depthHold
          ? m.overlay_depth_hold_at({ depth: rovTelemetryStore.desiredDepth.toFixed(1) })
          : m.overlay_depth_hold_off()}
      </span>
    </span>
  </DesiredDepthPopover>
);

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

export const DepthIndicator: Component<{ target: boolean }> = (props) => {
  const isVisible = useOverlayContentVisible();
  return (
    <Show when={isVisible()} fallback={<div class='hidden' />}>
      <Show when={props.target} fallback={<DepthInstrument />}>
        <div class='overlay-surface overlay-readings'>
          <TargetReading />
        </div>
      </Show>
    </Show>
  );
};
