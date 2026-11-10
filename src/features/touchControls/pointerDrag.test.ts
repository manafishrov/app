// @vitest-environment happy-dom
/* oxlint-disable no-magic-numbers, max-statements -- pointer lifecycle fixture */
import { createRoot } from 'solid-js';
import { expect, it, vi } from 'vitest';

import { createPointerDrag } from './pointerDrag';

it('releases capture and output on geometry changes, cancellation and unmount', () => {
  createRoot((dispose) => {
    const element = document.createElement('div');
    element.setPointerCapture = vi.fn();
    element.hasPointerCapture = vi.fn().mockReturnValue(true);
    const releaseCapture = vi.fn();
    element.releasePointerCapture = releaseCapture;
    const move = vi.fn();
    const release = vi.fn();
    const drag = createPointerDrag(move, release);
    const event = new PointerEvent('pointerdown', { pointerId: 1 });
    Object.defineProperty(event, 'currentTarget', { value: element });
    drag.onPointerDown(event);
    expect(move).toHaveBeenCalledOnce();
    expect(element.dataset['dragging']).toBe('true');
    globalThis.dispatchEvent(new Event('cockpit-geometry-change'));
    expect(releaseCapture).toHaveBeenCalledWith(1);
    expect(Object.hasOwn(element.dataset, 'dragging')).toBe(false);
    expect(release).toHaveBeenCalledOnce();
    drag.onPointerMove(event);
    expect(move).toHaveBeenCalledOnce();
    drag.onPointerDown(event);
    drag.onPointerCancel(event);
    expect(release).toHaveBeenCalledTimes(2);
    drag.onPointerDown(event);
    dispose();
    expect(release).toHaveBeenCalledTimes(3);
  });
});
