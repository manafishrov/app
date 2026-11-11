import type { Component } from 'solid-js';

import { Measurement } from '@manafishrov/ui/measurement';
import EditIcon from '~icons/material-symbols/edit-outline';

import * as m from '@/paraglide/messages';
import { OverlayWidgetType } from '@/stores/overlayTypes';
import { rovStatusStore } from '@/stores/rovStatus';
import { rovTelemetryStore } from '@/stores/rovTelemetry';

import { DesiredDepthPopover } from './DesiredDepthPopover';
import { useOverlayContentVisible } from './OverlayPreview';
import { compactStateLabel, useLegacyReadingState } from './widgets/LegacyReadingGuard';
import { readingStateLabel } from './widgets/readingFreshness';

/** Hold state is only shown while its own reading is current. */
const holdText = (known: boolean): string => {
  if (!known) {
    return m.overlay_depth_hold_unknown();
  }
  return rovStatusStore.depthHold
    ? m.overlay_depth_hold_at({ depth: rovTelemetryStore.desiredDepth.toFixed(1) })
    : m.overlay_depth_hold_off();
};

/** Depth is the cockpit's hero reading. What depth hold is doing sits beneath it,
 * and the whole instrument opens the depth hold editor. It handles its own stale
 * state so depth hold stays reachable, including Release, when depth is not fresh. */
const DepthInstrument: Component = () => {
  const isVisible = useOverlayContentVisible();
  const state = useLegacyReadingState(OverlayWidgetType.currentDepth);
  const holdState = useLegacyReadingState(OverlayWidgetType.depthHold);
  const ready = (): boolean => state() === 'ready';
  const holdKnown = (): boolean => holdState() === 'ready';
  const value = (): string =>
    ready() ? rovTelemetryStore.depth.toFixed(1) : compactStateLabel(state());
  return (
    <DesiredDepthPopover
      class='depth-instrument-action'
      disabled={!isVisible()}
      label={m.cockpit_depth_instrument_label({
        depth: ready() ? `${value()} m` : readingStateLabel(state()),
        hold: holdText(holdKnown()),
      })}
    >
      <span class='overlay-surface depth-instrument' data-reading-state={state()}>
        <span class='overlay-label'>{m.overlay_depth_current_short()}</span>
        <span class='depth-instrument-value'>
          {value()}
          <Show when={ready()}>
            <span class='overlay-unit'>m</span>
          </Show>
        </span>
        <span class='depth-instrument-hold' data-holding={holdKnown() && rovStatusStore.depthHold}>
          <span class='overlay-mode-dot' aria-hidden='true' />
          {holdText(holdKnown())}
        </span>
      </span>
    </DesiredDepthPopover>
  );
};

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
    <Show when={props.target} fallback={<DepthInstrument />}>
      <Show when={isVisible()} fallback={<div class='hidden' />}>
        <div class='overlay-surface overlay-readings'>
          <TargetReading />
        </div>
      </Show>
    </Show>
  );
};
