import type { Component } from 'solid-js';

import { SceneTools } from '@/features/cockpit/SceneTools';
import { recordingShownInScene } from '@/stores/cockpitView';

import { RecordingButton } from './RecordingButton';
import { SettingsLink } from './SettingsLink';
import { SystemHealthPopover } from './SystemHealthPopover';

/** The title bar actions, floating over the camera view on mobile. */
export const MobileToolbar: Component = () => (
  <div class='cockpit-toolbar cockpit-surface'>
    <SettingsLink isMac={false} />
    <SystemHealthPopover isMac={false} />
    <RecordingButton compact showDuration={!recordingShownInScene()} />
    <SceneTools />
  </div>
);
