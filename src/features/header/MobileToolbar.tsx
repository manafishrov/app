import type { Component } from 'solid-js';

import { recordingShownInScene } from '@/stores/cockpitView';

import { RecordingButton } from './RecordingButton';
import { SettingsLink } from './SettingsLink';
import { SystemHealthPopover } from './SystemHealthPopover';

/** The title bar actions, floating over the camera view on mobile. */
export const MobileToolbar: Component = () => (
  <div class='mobile-toolbar cockpit-surface'>
    <div class='flex items-center gap-2'>
      <SettingsLink isMac={false} />
      <SystemHealthPopover isMac={false} compact />
      <RecordingButton compact showDuration={!recordingShownInScene()} />
    </div>
  </div>
);
