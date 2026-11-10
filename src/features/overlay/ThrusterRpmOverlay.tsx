import type { Component } from 'solid-js';

import { Measurement } from '@manafishrov/ui/measurement';

import { rovConfigStore } from '@/stores/rovConfig';
import { rovTelemetryStore } from '@/stores/rovTelemetry';

import { useOverlayContentVisible } from './OverlayPreview';
import { thrusterRpmFor } from './thrusterRpm';

const ThrusterRpmOverlay: Component<{ index: number }> = (props) => {
  const isVisible = useOverlayContentVisible();

  return (
    <div class={isVisible() ? 'overlay-surface overlay-readings' : 'hidden'}>
      <Measurement
        class='overlay-reading'
        emphasis='tertiary'
        title={`T${props.index + 1} · RPM`}
        label={`T${props.index + 1}`}
        value={Math.round(
          thrusterRpmFor(
            props.index,
            rovConfigStore.thrusterPinSetup.identifiers,
            rovTelemetryStore.thrusterRpms,
          ),
        )}
        unit='rpm'
      />
    </div>
  );
};

export { ThrusterRpmOverlay };
