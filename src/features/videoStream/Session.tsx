import { toast } from '@manafishrov/ui/toaster';
import {
  createContext,
  useContext,
  type Accessor,
  type Component,
  type JSXElement,
} from 'solid-js';

import { registerDetectionVideo } from '@/features/detection/mobileCapture';
import { logError } from '@/lib/log';
import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';
import { recordingStore, setRecordingStore } from '@/stores/recording';

import { createRecording, type Recording, type RecordingEnd } from './recording';
import { createWebRTCConnection } from './stream';

export type VideoSession = {
  video: HTMLVideoElement;
  loading: Accessor<boolean>;
  error: Accessor<boolean>;
  /** WebRTC is missing on this system; retrying cannot help. */
  unsupported: Accessor<boolean>;
  park: () => void;
  setParking: (element: HTMLDivElement) => void;
};
const [undef] = [] as undefined[];
const VideoSessionContext = createContext<VideoSession>();
export const useVideoSession = (): VideoSession | undefined => useContext(VideoSessionContext);
const createVideoElement = (): HTMLVideoElement => {
  const video = document.createElement('video');
  video.autoplay = true;
  video.playsInline = true;
  video.muted = true;
  video.className = 'absolute inset-0 h-full w-full object-contain';
  return video;
};
const recorderEnded = (reason: RecordingEnd): void => {
  setRecordingStore({ isRecording: false, startTime: undef });
  toast.create({
    id: 'recording-session',
    title: reason === 'ended' ? m.cockpit_recording_ended() : m.cockpit_recording_failed(),
    type: reason === 'ended' ? 'warning' : 'error',
  });
};
const finalizeRecording = (recording: Recording): Promise<void> => {
  setRecordingStore('isFinalizing', true);
  return recording
    .stop()
    .catch(logError)
    .finally(() => {
      setRecordingStore('isFinalizing', false);
    });
};
const interruptRecording = (recording: Recording): Promise<void> => {
  if (!recordingStore.isRecording) {
    return recording.stop();
  }
  setRecordingStore({ isRecording: false, startTime: undef });
  toast.create({
    id: 'recording-session',
    title: m.cockpit_recording_interrupted_short(),
    description: m.cockpit_recording_interrupted(),
    type: 'warning',
  });
  return finalizeRecording(recording);
};
const useSessionRecording = (recording: Recording): void => {
  createEffect(
    on(
      () => recordingStore.isRecording,
      (current, previous) => {
        if (current && previous !== true) {
          recording.start();
        } else if (!current && previous === true) {
          finalizeRecording(recording).catch(logError);
        }
      },
    ),
  );
  createEffect(
    on(
      () => recordingStore.webrtcConnected,
      (current, previous) => {
        if (!current && previous === true && recordingStore.isRecording) {
          interruptRecording(recording).catch(logError);
        }
      },
    ),
  );
};
const useSessionCleanup = (
  video: HTMLVideoElement,
  dispose: () => void,
  recording: Recording,
): void => {
  if (isMobile) {
    onCleanup(registerDetectionVideo(video));
  }
  onCleanup(() => {
    dispose();
    setRecordingStore({ isRecording: false, startTime: undef });
    finalizeRecording(recording).catch(logError);
    video.remove();
  });
};
const createStreamStatus = (): Pick<VideoSession, 'loading' | 'error' | 'unsupported'> & {
  handlers: Parameters<typeof createWebRTCConnection>[1];
} => {
  const [loading, setLoading] = createSignal(true);
  const [error, setError] = createSignal(false);
  const [unsupported, setUnsupported] = createSignal(false);
  return {
    loading,
    error,
    unsupported,
    handlers: { setIsLoading: setLoading, setHasError: setError, setIsUnsupported: setUnsupported },
  };
};
/** Connects now, and again whenever the camera's address changes. */
const useSourceChanges = (setup: () => void): void => {
  createEffect(
    on(
      () =>
        [
          configStore.ipAddress,
          configStore.webrtcSignalingApiPort,
          configStore.webrtcSignalingApiPath,
        ] as const,
      () => {
        setup();
      },
    ),
  );
};
const createVideoSession = (): VideoSession => {
  const status = createStreamStatus();
  const [parking, setParking] = createSignal<HTMLDivElement>();
  const video = createVideoElement();
  const recording = createRecording(() => video, recorderEnded);
  const connection = createWebRTCConnection(
    () => video,
    status.handlers,
    () => interruptRecording(recording),
  );
  useSourceChanges(connection.setup);
  useSessionRecording(recording);
  useSessionCleanup(video, connection.dispose, recording);
  // Without a playing stream WebKit draws a play placeholder in the video. Opacity rather
  // Than `hidden`, so WebKit still autoplays the next stream.
  createEffect(() => {
    video.style.opacity = status.loading() || status.error() || status.unsupported() ? '0' : '';
  });
  return {
    video,
    loading: status.loading,
    error: status.error,
    unsupported: status.unsupported,
    park: (): void => {
      const element = parking();
      if (element) {
        element.append(video);
      }
    },
    setParking: (element): void => {
      setParking(element);
      element.append(video);
    },
  };
};
/** The recorder survives navigation; source replacement first finalizes its captured video. */
export const VideoSessionProvider: Component<{ children: JSXElement }> = (props) => {
  const session = createVideoSession();
  return (
    <VideoSessionContext.Provider value={session}>
      <div hidden aria-hidden='true' ref={session.setParking} />
      {props.children}
    </VideoSessionContext.Provider>
  );
};
