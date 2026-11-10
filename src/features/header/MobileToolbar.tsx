import type { Component } from 'solid-js';

import { configStore } from '@/stores/config';
import { getActiveLayout } from '@/stores/overlayLayout';

import { RecordingButton } from './RecordingButton';
import { SettingsLink } from './SettingsLink';
import { SystemHealthPopover } from './SystemHealthPopover';

const hasRecordingWidget = (): boolean => {
  const layout = getActiveLayout(configStore.overlay);
  return layout ? layout.widgets.some((widget) => widget.type === 'recording') : false;
};

/** The title bar actions, floating over the camera view on mobile. */
export const MobileToolbar: Component<{ details: boolean }> = (props) => (
  <div class='mobile-toolbar cockpit-surface'>
    <div class='flex items-center gap-2'>
      <SettingsLink isMac={false} />
      <SystemHealthPopover isMac={false} compact />
      <RecordingButton compact showDuration={!props.details || !hasRecordingWidget()} />
    </div>
  </div>
);
