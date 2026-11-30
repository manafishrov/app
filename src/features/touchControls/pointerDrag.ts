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

const NO_POINTER = -1;

const clearCapture = (element: HTMLElement | null, pointer: number): void => {
  if (element !== null) {
    if (element.hasPointerCapture(pointer)) {
      element.releasePointerCapture(pointer);
    }
    delete element.dataset['dragging'];
  }
};

// oxlint-disable-next-line max-lines-per-function -- paired handlers and cleanup share one capture owner
export const createPointerDrag = (
  onMove: (event: PointerEvent, element: HTMLElement) => void,
  onRelease: () => void,
): PointerDragHandlers => {
  let activePointer = NO_POINTER;
  let activeElement: HTMLElement | null = null;
  const reset = (): void => {
    const pointer = activePointer;
    activePointer = NO_POINTER;
    clearCapture(activeElement, pointer);
    activeElement = null;
    onRelease();
    if (pointer !== NO_POINTER) {
      globalThis.dispatchEvent(new Event('cockpit-control-release'));
    }
  };
  globalThis.addEventListener('cockpit-geometry-change', reset);
  onCleanup(() => {
    globalThis.removeEventListener('cockpit-geometry-change', reset);
    reset();
  });

  const release = (event: PointerEvent): void => {
    if (event.pointerId !== activePointer) {
      return;
    }
    reset();
  };

  return {
    onPointerDown: (event): void => {
      if (activePointer !== NO_POINTER || !(event.currentTarget instanceof HTMLElement)) {
        return;
      }
      event.preventDefault();
      activePointer = event.pointerId;
      activeElement = event.currentTarget;
      activeElement.dataset['dragging'] = 'true';
      event.currentTarget.setPointerCapture(event.pointerId);
      onMove(event, event.currentTarget);
    },
    onPointerMove: (event): void => {
      if (event.pointerId === activePointer && event.currentTarget instanceof HTMLElement) {
        onMove(event, event.currentTarget);
      }
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
};
