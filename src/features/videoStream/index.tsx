import type { Component } from 'solid-js';

import { Link } from '@manafishrov/ui/link';

import * as m from '@/paraglide/messages';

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
      <p class='camera-feedback' role='status'>
        {feedbackTitle(props.session)}
        <Show when={!props.session.unsupported()}>
          {'. '}
          {m.cockpit_video_go_to()}{' '}
          <Link to='/settings/app-connection'>{m.cockpit_video_connection_settings()}</Link>
        </Show>
      </p>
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
