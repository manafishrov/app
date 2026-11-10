import type { Component } from 'solid-js';

import { Measurement } from '@manafishrov/ui/measurement';

import * as m from '@/paraglide/messages';
import { rovTelemetryStore } from '@/stores/rovTelemetry';

import { useOverlayContentVisible } from './OverlayPreview';
const ELECTRONICS_TEMP_WARN = 80;
const ELECTRONICS_TEMP_CRITICAL = 90;
export const TemperatureIndicator: Component<{ electronics: boolean }> = (props) => {
  const isVisible = useOverlayContentVisible();
  const temperature = (): number =>
    props.electronics
      ? rovTelemetryStore.electronicsTemperature
      : rovTelemetryStore.waterTemperature;
  return (
    <div class={isVisible() ? 'overlay-surface overlay-readings' : 'hidden'}>
      <Measurement
        class='overlay-reading'
        data-critical={props.electronics && temperature() >= ELECTRONICS_TEMP_CRITICAL}
        data-warning={
          props.electronics &&
          temperature() >= ELECTRONICS_TEMP_WARN &&
          temperature() < ELECTRONICS_TEMP_CRITICAL
        }
        label={
          props.electronics
            ? m.overlay_temperature_internal_short()
            : m.overlay_temperature_external_short()
        }
        value={temperature().toFixed(1)}
        unit='°C'
      />
    </div>
  );
};
