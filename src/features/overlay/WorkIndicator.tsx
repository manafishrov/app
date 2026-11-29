import type { Component } from 'solid-js';

import * as m from '@/paraglide/messages';
import { rovTelemetryStore } from '@/stores/rovTelemetry';

import { useOverlayContentVisible } from './OverlayPreview';

const MAX_PERCENTAGE = 100;

const WorkIndicator: Component = () => {
  const isVisible = useOverlayContentVisible();
  const percentage = (): number =>
    Math.min(MAX_PERCENTAGE, Math.max(0, rovTelemetryStore.workIndicatorPercentage));
  return (
    <div
      class={
        isVisible() ? 'overlay-surface overlay-reading overlay-work overflow-hidden' : 'hidden'
      }
      role='meter'
      aria-label={m.overlay_widget_work_indicator()}
      aria-valuemin={0}
      aria-valuemax={MAX_PERCENTAGE}
      aria-valuenow={percentage()}
    >
      <span class='overlay-label'>{m.overlay_work_short()}</span>
      <span class='overlay-value'>{percentage().toFixed(0)}%</span>
      <span class='overlay-work-track' aria-hidden='true'>
        {/* The theme's active colour when idle, blending to its critical colour at full effort. */}
        <span
          style={{
            width: `${percentage()}%`,
            'background-color': `color-mix(in oklab, var(--instrument-critical) ${percentage()}%, var(--instrument-active))`,
          }}
        />
      </span>
    </div>
  );
};

export { WorkIndicator };
