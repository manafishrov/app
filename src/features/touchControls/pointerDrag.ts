/*
 * Tracks the single pointer that started on a control, even after it slides
 * off, so two thumbs can drive two controls at once.
 */
export type PointerDragHandlers = {
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: (event: PointerEvent) => void;
  onPointerUp: (event: PointerEvent) => void;
  onPointerCancel: (event: PointerEvent) => void;
  onLostPointerCapture: (event: PointerEvent) => void;
};

type Capture = { element: HTMLElement; pointer: number; rect: DOMRect };

const padMoved = ({ element, rect }: Capture): boolean => {
  const current = element.getBoundingClientRect();
  return (
    !element.isConnected ||
    current.left !== rect.left ||
    current.top !== rect.top ||
    current.width !== rect.width ||
    current.height !== rect.height
  );
};

// oxlint-disable-next-line max-lines-per-function -- paired handlers and cleanup share one capture owner
export const createPointerDrag = (
  onMove: (event: PointerEvent, rect: DOMRect) => void,
  onRelease: () => void,
): PointerDragHandlers => {
  let capture: Capture | null = null;
  const reset = (): void => {
    if (!capture) {
      return;
    }
    const { element, pointer } = capture;
    capture = null;
    if (element.hasPointerCapture(pointer)) {
      element.releasePointerCapture(pointer);
    }
    delete element.dataset['dragging'];
    onRelease();
    globalThis.dispatchEvent(new Event('cockpit-control-release'));
  };
  // Video and HUD changes can leave the captured pad in exactly the same place.
  const checkGeometry = (): void => {
    if (capture && padMoved(capture)) {
      reset();
    }
  };
  globalThis.addEventListener('cockpit-geometry-change', checkGeometry);
  globalThis.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);
  onCleanup(() => {
    globalThis.removeEventListener('cockpit-geometry-change', checkGeometry);
    globalThis.removeEventListener('blur', reset);
    document.removeEventListener('visibilitychange', reset);
    reset();
  });

  const release = (event: PointerEvent): void => {
    if (capture && event.pointerId === capture.pointer) {
      reset();
    }
  };

  return {
    onPointerDown: (event): void => {
      const element = event.currentTarget;
      if (capture || !(element instanceof HTMLElement)) {
        return;
      }
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      capture = { element, pointer: event.pointerId, rect: element.getBoundingClientRect() };
      element.dataset['dragging'] = 'true';
      onMove(event, capture.rect);
    },
    onPointerMove: (event): void => {
      if (capture && event.pointerId === capture.pointer) {
        onMove(event, capture.rect);
      }
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
};
