import type { Accessor } from 'solid-js';

type Point = { left: number; top: number };

export type PanelDrag = {
  /** Where the panel was dragged to; undefined while it sits in its default corner. */
  position: Accessor<Point | undefined>;
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: (event: PointerEvent) => void;
  onPointerUp: () => void;
};

const [undef] = [] as undefined[];
/** Space kept between the panel and the window edge, and below the title bar. */
const MARGIN = 8;
const TOP_MARGIN = 36;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

/** Lets a panel be dragged by its header without leaving the window. */
export const createPanelDrag = (panel: Accessor<HTMLElement | undefined>): PanelDrag => {
  const [position, setPosition] = createSignal<Point>();
  let grip: { offsetX: number; offsetY: number } | undefined = undef;
  return {
    position,
    onPointerDown: (event): void => {
      const element = panel();
      const onControl =
        event.target instanceof Element && event.target.closest('button, input') !== null;
      if (!element || onControl || !(event.currentTarget instanceof Element)) {
        return;
      }
      const rect = element.getBoundingClientRect();
      grip = { offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event): void => {
      const element = panel();
      if (!grip || !element) {
        return;
      }
      setPosition({
        left: clamp(
          event.clientX - grip.offsetX,
          MARGIN,
          innerWidth - element.offsetWidth - MARGIN,
        ),
        top: clamp(event.clientY - grip.offsetY, TOP_MARGIN, innerHeight - TOP_MARGIN - MARGIN),
      });
    },
    onPointerUp: (): void => {
      grip = undef;
    },
  };
};
