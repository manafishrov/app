import type { Component, JSXElement } from 'solid-js';

import { useVideoAspect } from './aspect';
import { useVideoSession } from './Session';

/** Video, detections and saved grid coordinates share the actual image rectangle. */
const CameraFrame: Component<{
  children: JSXElement;
  class?: string;
  ref?: (element: HTMLDivElement) => void;
}> = (props) => {
  const session = useVideoSession();
  const aspect = useVideoAspect(session && session.video);
  const [frame, setFrame] = createSignal<HTMLDivElement>();
  const [offsets, setOffsets] = createSignal<Record<string, string>>({});
  createEffect(() => {
    const element = frame();
    if (!element) {
      return;
    }
    const measure = (): void => {
      const rect = element.getBoundingClientRect();
      setOffsets({
        '--camera-top': `${rect.top}px`,
        '--camera-right': `${innerWidth - rect.right}px`,
        '--camera-bottom': `${innerHeight - rect.bottom}px`,
        '--camera-left': `${rect.left}px`,
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    measure();
    onCleanup(() => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    });
  });
  return (
    <div
      ref={(element) => {
        setFrame(element);
        if (props.ref) {
          props.ref(element);
        }
      }}
      data-camera-frame
      class={`relative isolate overflow-hidden bg-(--scene-background) ${props.class ?? ''}`}
      style={{ '--camera-aspect': aspect(), 'aspect-ratio': aspect(), ...offsets() }}
    >
      {props.children}
    </div>
  );
};

export { CameraFrame };
