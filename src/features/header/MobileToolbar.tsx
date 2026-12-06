import type { Component } from 'solid-js';

import { SceneTools } from '@/features/cockpit/SceneTools';
import { recordingShownInScene } from '@/stores/cockpitView';

import { RecordingButton } from './RecordingButton';
import { SettingsLink } from './SettingsLink';
import { SystemHealthPopover } from './SystemHealthPopover';

/**
 * The title bar actions, floating over the camera view on mobile. Two halves:
 * in portrait they sit in the top corners either side of the camera cutout; in
 * landscape they stack into a square in the top right.
 */
export const MobileToolbar: Component = () => (
  <>
    <div class='cockpit-toolbar cockpit-toolbar--start cockpit-surface'>
      <SettingsLink isMac={false} />
      <SystemHealthPopover isMac={false} />
    </div>
    <div class='cockpit-toolbar cockpit-toolbar--end cockpit-surface'>
      <RecordingButton compact showDuration={!recordingShownInScene()} />
      <SceneTools />
    </div>
  </>
);
