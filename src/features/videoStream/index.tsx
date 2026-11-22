import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import { Link } from '@manafishrov/ui/link';
import VideocamOffIcon from '~icons/material-symbols/videocam-off-outline';

import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';

import { useVideoSession, type VideoSession } from './Session';
import { ShutterFlash } from './ShutterFlash';

const feedbackTitle = (session: VideoSession): string => {
  if (session.unsupported()) {
    return m.video_stream_unsupported();
  }
  return session.error() ? m.cockpit_video_unavailable() : m.cockpit_video_connecting();
};

const VideoFeedback: Component<{ session: VideoSession; preview: boolean }> = (props) => (
  <Show when={props.session.loading() || props.session.error() || props.session.unsupported()}>
    <Show
      when={!props.preview}
      fallback={
        <p class='sr-only' role='status'>
          {m.overlay_layout_offline()}
        </p>
      }
    >
      <div class='camera-feedback' role='status'>
        <VideocamOffIcon class='size-6' aria-hidden='true' />
        <strong>{feedbackTitle(props.session)}</strong>
        <p>
          {connectionStatusStore.isConnected
            ? m.cockpit_video_control_online()
            : m.cockpit_video_control_offline()}
        </p>
        <span class='camera-retry-note'>{m.cockpit_video_retry_note()}</span>
        <div class='flex flex-wrap justify-center gap-2'>
          <Show when={!props.session.unsupported()}>
            <Button
              variant='outline'
              size='sm'
              aria-label={m.cockpit_retry_video()}
              disabled={props.session.loading()}
              onClick={props.session.retry}
            >
              {m.cockpit_retry_video_short()}
            </Button>
          </Show>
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
      <ShutterFlash />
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
