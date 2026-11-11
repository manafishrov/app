import type { Component, JSXElement } from 'solid-js';

import { Measurement } from '@manafishrov/ui/measurement';

import type { OverlayWidgetType } from '@/stores/overlayTypes';

import * as m from '@/paraglide/messages';
import { capabilityStore, type ReadingDescriptor, type ReadingSample } from '@/stores/capabilities';

import { useIsOverlayPreview } from '../OverlayPreview';
import {
  compactStateLabel,
  readingStateLabel,
  useReadingFreshness,
  type ReadingState,
} from './readingFreshness';

const ATTITUDE = [
  'pitch',
  'roll',
  'yaw',
  'desiredPitch',
  'desiredRoll',
  'desiredYaw',
  'autoStabilization',
];
const SHORT_LABELS: Partial<Record<OverlayWidgetType, () => string>> = {
  autoStabilization: m.overlay_stabilization_short,
  depthHold: m.overlay_depth_hold_short,
  currentDepth: m.overlay_depth_current_short,
  desiredDepth: m.overlay_depth_target_short,
  batteryLevel: m.cockpit_battery,
  waterTemperature: m.overlay_temperature_external_short,
  electronicsTemperature: m.overlay_temperature_internal_short,
  workIndicator: m.cockpit_work_short,
  currentDraw: m.cockpit_current_short,
  attitudeScientific: m.cockpit_attitude_short,
  attitudeClassic: m.cockpit_attitude_short,
  attitudeModel3D: m.cockpit_attitude_short,
};
const compactLabel = (type: OverlayWidgetType, label: string): string => {
  if (type.startsWith('thrusterRpm')) {
    return type.replace('thrusterRpm', 'T');
  }
  const short = SHORT_LABELS[type];
  return short ? short() : label;
};
const SOURCES: Partial<Record<OverlayWidgetType, readonly string[]>> = {
  attitudeScientific: ATTITUDE,
  attitudeClassic: ATTITUDE,
  attitudeModel3D: ATTITUDE,
  currentDepth: ['depth'],
  desiredDepth: ['desiredDepth'],
  batteryLevel: ['batteryPercentage'],
  currentDraw: ['currentDraw'],
  waterTemperature: ['waterTemperature'],
  electronicsTemperature: ['electronicsTemperature'],
  workIndicator: ['workIndicatorPercentage'],
  autoStabilization: ['autoStabilization'],
  depthHold: ['depthHold'],
  thrusterRpm1: ['thrusterRpms'],
  thrusterRpm2: ['thrusterRpms'],
  thrusterRpm3: ['thrusterRpms'],
  thrusterRpm4: ['thrusterRpms'],
  thrusterRpm5: ['thrusterRpms'],
  thrusterRpm6: ['thrusterRpms'],
  thrusterRpm7: ['thrusterRpms'],
  thrusterRpm8: ['thrusterRpms'],
};
export const useLegacyReadingState = (type: OverlayWidgetType): (() => ReadingState) => {
  const preview = useIsOverlayPreview();
  const readings = (SOURCES[type] ?? []).map((source) => {
    const id = `rov.${source}`;
    return useReadingFreshness(
      (): ReadingDescriptor | undefined =>
        capabilityStore.catalog.readings.find((reading) => reading.id === id),
      (): ReadingSample | undefined => capabilityStore.samples[id],
      preview,
    );
  });
  return () =>
    preview()
      ? 'ready'
      : (readings.map((reading) => reading.state()).find((state) => state !== 'ready') ?? 'ready');
};

type FallbackKind = 'mode' | 'diagram' | 'reading';
const fallbackKind = (type: OverlayWidgetType): FallbackKind => {
  if (type === 'autoStabilization' || type === 'depthHold') {
    return 'mode';
  }
  return type.startsWith('attitude') ? 'diagram' : 'reading';
};

/** Gate legacy projected values at their shared render boundary, including attitude canvases. */
export const LegacyReadingGuard: Component<{
  type: OverlayWidgetType;
  label: string;
  children: JSXElement;
}> = (props) => {
  const state = useLegacyReadingState(props.type);
  const kind = (): FallbackKind => fallbackKind(props.type);
  return (
    <Show
      when={state() === 'ready'}
      fallback={
        <div
          class='overlay-surface legacy-unavailable'
          role='img'
          data-reading-state={state()}
          data-kind={kind()}
          aria-label={`${props.label}: ${readingStateLabel(state())}`}
        >
          <Switch
            fallback={
              <Measurement
                label={compactLabel(props.type, props.label)}
                value={compactStateLabel(state())}
                state={state()}
              />
            }
          >
            <Match when={kind() === 'mode'}>
              <span class='overlay-lamp' aria-hidden='true' />
              <span class='overlay-mode-label'>{compactLabel(props.type, props.label)}</span>
              <span class='overlay-mode-state'>{compactStateLabel(state())}</span>
            </Match>
            {/* An empty dial keeps the instrument recognisable without implying a level attitude. */}
            <Match when={kind() === 'diagram'}>
              <span class='overlay-label'>{compactLabel(props.type, props.label)}</span>
              <span class='legacy-dial' aria-hidden='true'>
                {compactStateLabel(state())}
              </span>
            </Match>
          </Switch>
        </div>
      }
    >
      {props.children}
    </Show>
  );
};
