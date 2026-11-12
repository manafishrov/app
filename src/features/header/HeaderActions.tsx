import type { Component } from 'solid-js';

import { useRouterState } from '@tanstack/solid-router';

import { SceneTools } from '@/features/cockpit/SceneTools';

import { RecordingButton } from './RecordingButton';
import { SettingsLink } from './SettingsLink';
import { SystemHealthPopover } from './SystemHealthPopover';

/** The cockpit's view menu joins the app actions while the cockpit is open. */
export const HeaderActions: Component<{ isMac: boolean }> = (props) => {
  const inCockpit = useRouterState({ select: (state) => state.location.pathname === '/' });
  return (
    <div class='flex items-center gap-1'>
      <Show when={inCockpit()}>
        <SceneTools titleBar />
      </Show>
      <RecordingButton />
      <SystemHealthPopover isMac={props.isMac} />
      <SettingsLink isMac={props.isMac} />
    </div>
  );
};
