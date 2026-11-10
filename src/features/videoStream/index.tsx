import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import { Link } from '@manafishrov/ui/link';
import VideocamOffIcon from '~icons/material-symbols/videocam-off-outline';

import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';

import { useVideoSession, type VideoSession } from './Session';

const VideoFeedback: Component<{ session: VideoSession; preview: boolean }> = (props) => (
  <Show when={props.session.loading() || props.session.error()}>
    <Show
      when={!props.preview}
      fallback={
        <div class='absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-white/70'>
          <div>
            <p class='sr-only'>{m.overlay_layout_offline()}</p>
            <p>{m.overlay_layout_offline_hint()}</p>
          </div>
        </div>
      }
    >
      <div class='camera-feedback' role='status'>
        <VideocamOffIcon class='size-6' aria-hidden='true' />
        <strong>
          {props.session.error() ? m.cockpit_video_unavailable() : m.cockpit_video_connecting()}
        </strong>
        <p>
          {connectionStatusStore.isConnected
            ? m.cockpit_video_control_online()
            : m.cockpit_video_control_offline()}
        </p>
        <span class='camera-retry-note'>{m.cockpit_video_retry_note()}</span>
        <div class='flex flex-wrap justify-center gap-2'>
          <Button
            variant='outline'
            size='sm'
            aria-label={m.cockpit_retry_video()}
            disabled={props.session.loading()}
            onClick={props.session.retry}
          >
            {m.cockpit_retry_video_short()}
          </Button>
          <Link
            variant='outline'
            size='sm'
            to='/settings/app-connection'
            aria-label={m.cockpit_connection_settings()}
          >
            {m.common_settings()}
          </Link>
        </div>
      </div>
    </Show>
  </Show>
);

const LiveStream: Component<{ preview: boolean }> = (props) => {
  const session = useVideoSession();
  const [mount, setMount] = createSignal<HTMLDivElement>();
  onMount(() => {
    const element = mount();
    if (session && element) {
      element.append(session.video);
    }
  });
  onCleanup(() => {
    if (session) {
      session.park();
    }
  });
  return (
    <>
      <div ref={setMount} class='absolute inset-0' />
      <Show when={session}>
        {(current) => (
          <Show when={props.preview}>
            <VideoFeedback session={current()} preview />
          </Show>
        )}
      </Show>
    </>
  );
};

export const CameraFeedback: Component = () => {
  const session = useVideoSession();
  return (
    <Show when={session}>{(current) => <VideoFeedback session={current()} preview={false} />}</Show>
  );
};

export const VideoStream: Component<{ preview?: boolean }> = (props) => (
  <LiveStream preview={props.preview === true} />
);
