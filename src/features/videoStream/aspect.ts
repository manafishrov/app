import { createSignal, onCleanup, onMount, type Accessor } from 'solid-js';

import { rovConfigStore } from '@/stores/rovConfig';

/** Metadata wins over configuration, including changes within a live stream. */
export const useVideoAspect = (video: HTMLVideoElement | undefined): Accessor<number> => {
  const [intrinsic, setIntrinsic] = createSignal<number | null>(null);
  const measure = (): void => {
    setIntrinsic(
      video && video.videoWidth > 0 && video.videoHeight > 0
        ? video.videoWidth / video.videoHeight
        : null,
    );
  };
  const reset = (): void => {
    setIntrinsic(null);
  };
  onMount(() => {
    measure();
    if (video) {
      video.addEventListener('loadedmetadata', measure);
      video.addEventListener('resize', measure);
      video.addEventListener('emptied', reset);
      video.addEventListener('loadstart', reset);
    }
  });
  onCleanup(() => {
    if (video) {
      video.removeEventListener('loadedmetadata', measure);
      video.removeEventListener('resize', measure);
      video.removeEventListener('emptied', reset);
      video.removeEventListener('loadstart', reset);
    }
  });
  return () => intrinsic() ?? rovConfigStore.camera.width / rovConfigStore.camera.height;
};
