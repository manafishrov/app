import type { Accessor, Component } from 'solid-js';

import { Toast, Toaster as ToastGroup, type ToastOptions } from '@ark-ui/solid/toast';
import { buttonVariants } from '@manafishrov/ui/button';
import { toast } from '@manafishrov/ui/toaster';
import { useLocation } from '@tanstack/solid-router';
import { Portal } from 'solid-js/web';

import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { desiredDepthPopupStore } from '@/stores/desiredDepthPopup';

import { rememberFeedback } from './history';
import { MessageHistory } from './MessageHistory';
import { sceneFeedbackRegion, type Region } from './region';
import { feedbackCamera } from './scene';

const rect = (element: Element): Region => {
  const box = element.getBoundingClientRect();
  return { left: box.left, top: box.top, width: box.width, height: box.height };
};
const measureScene = (camera: HTMLDivElement | null): Region | null => {
  if (!camera) {
    return null;
  }
  const viewport = globalThis.visualViewport;
  return sceneFeedbackRegion(
    rect(camera),
    {
      left: viewport ? viewport.offsetLeft : 0,
      top: viewport ? viewport.offsetTop : 0,
      width: viewport ? viewport.width : innerWidth,
      height: viewport ? viewport.height : innerHeight,
    },
    [
      ...document.querySelectorAll(
        '.cockpit-toolbar > *, .touch-cluster, .camera-instruments .overlay-surface',
      ),
    ].map((action) => rect(action)),
  );
};
const useSceneRegion = (): Accessor<Region | null> => {
  const location = useLocation();
  const [region, setRegion] = createSignal<Region | null>(null);
  createEffect(() => {
    const camera = isMobile && location().pathname === '/' ? feedbackCamera() : null;
    const measure = (): void => {
      setRegion(measureScene(camera));
    };
    const observer = new ResizeObserver(measure);
    const controls = new MutationObserver(measure);
    const frame = requestAnimationFrame(() => {
      if (camera) {
        observer.observe(camera);
        if (camera.parentElement) {
          observer.observe(camera.parentElement);
          const cockpit = camera.closest('.cockpit');
          if (cockpit) {
            controls.observe(cockpit, { childList: true, subtree: true });
          }
          for (const control of document.querySelectorAll(
            '.cockpit-toolbar > *, .touch-cluster, .camera-instruments .overlay-surface',
          )) {
            observer.observe(control);
          }
        }
      }
      measure();
    });
    globalThis.addEventListener('resize', measure);
    const viewport = globalThis.visualViewport;
    if (viewport) {
      viewport.addEventListener('resize', measure);
    }
    onCleanup(() => {
      observer.disconnect();
      controls.disconnect();
      cancelAnimationFrame(frame);
      globalThis.removeEventListener('resize', measure);
      if (viewport) {
        viewport.removeEventListener('resize', measure);
      }
    });
  });
  return region;
};
const regionStyle = (region: Region | null): Record<string, string> =>
  region
    ? {
        left: `${region.left}px`,
        top: `${region.top}px`,
        width: `${region.width}px`,
        height: `${region.height}px`,
      }
    : {};

const FeedbackItem: Component<{ item: Accessor<ToastOptions> }> = (props) => (
  <Toast.Root class='feedback-card border border-border bg-popover text-popover-foreground shadow-lg'>
    <div class='feedback-copy'>
      <Toast.Title class='text-sm font-semibold'>{props.item().title}</Toast.Title>
      <Show when={props.item().description}>
        <Toast.Description class='mt-1 text-xs text-muted-foreground'>
          {props.item().description}
        </Toast.Description>
      </Show>
    </div>
    <div class='feedback-actions'>
      <Show when={props.item().action}>
        {(action) => (
          <Toast.ActionTrigger
            class={buttonVariants({
              variant: 'secondary',
              class: 'min-h-11 min-w-0 flex-1 whitespace-normal',
            })}
          >
            {action().label}
          </Toast.ActionTrigger>
        )}
      </Show>
      <MessageHistory details />
      <Toast.CloseTrigger
        class={buttonVariants({ variant: 'outline', class: 'min-h-11 min-w-11' })}
        aria-label={m.feedback_dismiss()}
      >
        ×
      </Toast.CloseTrigger>
    </div>
  </Toast.Root>
);
export const FeedbackToaster: Component = () => {
  const region = useSceneRegion();
  const suspended = (): boolean => Boolean(region() && desiredDepthPopupStore.isOpen);
  toast.attrs.max = 1;
  toast.attrs.overlap = false;
  onCleanup(
    toast.subscribe((value: unknown) => {
      rememberFeedback(value);
      // Creation publishes before insertion. Pause after insertion so new feedback
      // Cannot expire unseen while an editor is open.
      if (
        value !== null &&
        typeof value === 'object' &&
        'id' in value &&
        typeof value.id === 'string' &&
        !('message' in value) &&
        !('dismiss' in value)
      ) {
        const { id } = value;
        requestAnimationFrame(() => {
          if (suspended()) {
            toast.pause(id);
          }
        });
      }
    }),
  );
  createEffect(() => {
    if (suspended()) {
      toast.pause();
    } else {
      toast.resume();
    }
  });
  return (
    <Portal>
      <div
        class='feedback-viewport'
        data-scene-bound={region() !== null}
        data-suspended={suspended()}
        style={regionStyle(region())}
      >
        <ToastGroup toaster={toast}>{(item) => <FeedbackItem item={item} />}</ToastGroup>
      </div>
    </Portal>
  );
};
