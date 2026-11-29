import type { Accessor, Component, JSX } from 'solid-js';

import type { ModelAppearance } from '@/stores/modelAppearance';

import { useModel3DAttitudeIndicator } from '@/features/overlay/model3DAttitudeIndicator/Parts';
import { MODEL_URL } from '@/features/rovModel/constants';
import { loadModel } from '@/features/rovModel/model';
import * as m from '@/paraglide/messages';

const PREVIEW_SIZE = 320;
const START_YAW = 35;
const START_PITCH = 20;
const MAX_PITCH = 70;
const DEGREES_PER_PIXEL = 0.5;

const clampPitch = (pitch: number): number => Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch));

type DragRotation = {
  yaw: Accessor<number>;
  pitch: Accessor<number>;
  handlers: Pick<
    JSX.HTMLAttributes<HTMLCanvasElement>,
    'onPointerDown' | 'onPointerMove' | 'onPointerUp' | 'onPointerCancel'
  >;
};

/** Turn the model by dragging: sideways for yaw, up and down for pitch. */
const useDragRotation = (): DragRotation => {
  const [yaw, setYaw] = createSignal(START_YAW);
  const [pitch, setPitch] = createSignal(START_PITCH);
  const [dragFrom, setDragFrom] = createSignal<{ left: number; top: number }>();
  const stop = (): void => {
    setDragFrom();
  };
  return {
    yaw,
    pitch,
    handlers: {
      onPointerDown: (event): void => {
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragFrom({ left: event.clientX, top: event.clientY });
      },
      onPointerMove: (event): void => {
        const from = dragFrom();
        if (!from) {
          return;
        }
        setYaw((value) => value - (event.clientX - from.left) * DEGREES_PER_PIXEL);
        setPitch((value) => clampPitch(value + (event.clientY - from.top) * DEGREES_PER_PIXEL));
        setDragFrom({ left: event.clientX, top: event.clientY });
      },
      onPointerUp: stop,
      onPointerCancel: stop,
    },
  };
};

/** The ROV model in the chosen appearance; drag to turn it. */
export const ModelPreview: Component<{ appearance: ModelAppearance }> = (props) => {
  const [gltf] = createResource(() => MODEL_URL, loadModel);
  const rotation = useDragRotation();
  const refs: { canvas?: HTMLCanvasElement } = {};

  // The indicator turns the model by its yaw offset from the desired heading.
  useModel3DAttitudeIndicator(
    {
      size: PREVIEW_SIZE,
      get pitch(): number {
        return rotation.pitch();
      },
      roll: 0,
      yaw: 0,
      get desiredYaw(): number {
        return rotation.yaw();
      },
      autoStabilization: true,
      get appearance(): ModelAppearance {
        return props.appearance;
      },
    },
    gltf,
    () => refs.canvas,
  );

  return (
    <canvas
      ref={(element) => {
        refs.canvas = element;
      }}
      role='img'
      aria-label={m.model_preview_label()}
      class='size-80 shrink-0 cursor-grab touch-none rounded-xl bg-muted/40 active:cursor-grabbing'
      {...rotation.handlers}
    />
  );
};
