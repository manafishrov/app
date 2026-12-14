// @vitest-environment happy-dom
/* oxlint-disable no-magic-numbers -- Pixel fixtures. */
/* oxlint-disable max-statements -- Keep the complete scene interaction in one test. */
import type * as SolidRouter from '@tanstack/solid-router';
import type { Component, JSXElement } from 'solid-js';

import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DIRECTION_VECTOR_SEND_INTERVAL_MS } from '@/input/directionVector';
import {
  receiveCapabilityCatalog,
  receiveCapabilitySamples,
  resetCapabilities,
} from '@/stores/capabilities';
import { defaultConfig, setConfigStore } from '@/stores/config';
import { setConnectionStatusStore } from '@/stores/connectionStatus';
import { desiredDepthPopupStore, openDesiredDepthPopup } from '@/stores/desiredDepthPopup';
import { setDetectionStore } from '@/stores/detection';
import catalog from '@/stores/fixtures/capabilityCatalog.json';
import { isInputSuppressed } from '@/stores/inputState';
import { createDefaultOverlayConfig, createDefaultOverlayLayout } from '@/stores/overlayDefaults';
import { setDeviceLayoutId } from '@/stores/overlayLayoutChoice';
import { rovConfigStore, setRovConfigStore } from '@/stores/rovConfig';
import { getRovOverlay } from '@/stores/rovOverlay';
import { sendDirectionVector } from '@/tauri';
import { invokeAction } from '@/tauri/capabilities';

import { Route } from './index';

const platform = vi.hoisted(() => ({ isMobile: false, hasTouchScreen: true }));
vi.mock('@/lib/platform', () => platform);

vi.mock('@/lib/log', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarn: vi.fn() }));
vi.mock('@/tauri', () => ({
  deactivateDirectionVector: vi.fn<() => Promise<void>>().mockResolvedValue(),
  sendDirectionVector: vi.fn<() => Promise<void>>().mockResolvedValue(),
}));
vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: (): object => ({
    isFullscreen: vi.fn<() => Promise<boolean>>().mockResolvedValue(false),
    onResized: vi.fn<() => Promise<() => void>>().mockResolvedValue(vi.fn()),
  }),
}));
vi.mock('@/tauri/capabilities', () => ({
  invokeAction: vi.fn<() => Promise<void>>().mockResolvedValue(),
}));
vi.mock('@/tauri/gamepad', () => ({ playConfirmHaptic: vi.fn() }));
vi.mock('@/tauri/desiredDepth', () => ({
  setDesiredDepth: vi.fn<() => Promise<void>>().mockResolvedValue(),
}));
vi.mock('@tanstack/solid-router', (importOriginal) =>
  importOriginal<typeof SolidRouter>().then((original) => ({
    ...original,
    Link: (props: { children: JSXElement; to: string }): JSXElement => (
      <a href={props.to}>{props.children}</a>
    ),
  })),
);
vi.mock('@/features/videoStream', () => ({
  VideoStream: (): JSXElement => <video />,
  CameraFeedback: (): JSXElement => <></>,
}));
vi.mock('@/features/header/MobileToolbar', () => ({
  MobileToolbar: (): JSXElement => <div data-testid='mobile-toolbar' />,
}));

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The route always declares a component.
const HomePage = Route.options.component as Component;
const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};
const strokeRect = vi.fn();

beforeEach(() => {
  // Phones start on Viewing; these tests look at the full Piloting layout.
  setDeviceLayoutId('default');
  document.body.append(host);
  setDetectionStore('frame', null);
  setRovConfigStore({
    ...rovConfigStore,
    overlay: createDefaultOverlayConfig({ piloting: 'Piloting', viewing: 'Viewing' }),
  });
  setConnectionStatusStore({ isConnected: true, delay: 24 });
  receiveCapabilityCatalog(catalog);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Drawing context fixture.
    {
      clearRect: vi.fn(),
      setTransform: vi.fn(),
      strokeRect,
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: vi.fn().mockReturnValue({ width: 30 }),
    } as unknown as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  dispose();
  host.remove();
  resetCapabilities();
  strokeRect.mockClear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  platform.isMobile = false;
  setConfigStore(structuredClone(defaultConfig));
});

const mountCockpit = (mobile: boolean): void => {
  platform.isMobile = mobile;
  const config = structuredClone(defaultConfig);
  config.touchControls.enabled = mobile;
  setConfigStore(config);
  dispose = render(() => <HomePage />, host);
};

const required = <Target extends Element = HTMLElement>(selector: string): Target => {
  const element = document.querySelector<Target>(selector);
  if (!element) {
    throw new Error(`Missing cockpit element ${selector}`);
  }
  return element;
};

const sizeOverlay = (): void => {
  const canvas = required('[data-camera-frame] canvas');
  Object.defineProperties(canvas, {
    clientWidth: { configurable: true, value: 640 },
    clientHeight: { configurable: true, value: 480 },
  });
};

it.each([
  { name: 'mobile', mobile: true },
  { name: 'desktop', mobile: false },
])('draws detections over the camera view on $name', ({ mobile }) => {
  mountCockpit(mobile);

  const frame = required('[data-camera-frame]');
  expect(frame.querySelector('video')).not.toBeNull();
  const primaryIds = ['connection-status', 'battery', 'stabilization', 'depth'];
  for (const id of primaryIds) {
    expect(frame.querySelector(`[data-widget-id="${id}"]`)).not.toBeNull();
  }
  expect(frame.querySelectorAll('[data-widget-id]')).toHaveLength(
    createDefaultOverlayLayout('Piloting').widgets.length,
  );
  sizeOverlay();
  setDetectionStore('frame', {
    capturedAt: Date.now(),
    frameWidth: 640,
    frameHeight: 480,
    detections: [
      {
        trackId: 1,
        classId: 0,
        label: 'fish',
        confidence: 0.9,
        left: 0.25,
        top: 0.25,
        width: 0.5,
        height: 0.5,
      },
    ],
  });
  expect(strokeRect).toHaveBeenCalledExactlyOnceWith(160, 120, 320, 240);
  expect(host.querySelector('.touch-controls') !== null).toBe(mobile);
});

const buttonIn = (id: string): HTMLButtonElement =>
  required<HTMLButtonElement>(`[data-widget-id="${id}"] button`);
it('toggles the existing stabilization widget', () => {
  dispose = render(() => <HomePage />, host);
  const button = buttonIn('stabilization');
  const pressed = button.getAttribute('aria-pressed') === 'true';
  button.click();
  return vi.waitFor(() => {
    expect(invokeAction).toHaveBeenCalledWith('rov.autoStabilization.set', 'press', !pressed);
    expect(button.getAttribute('aria-pressed')).toBe(String(!pressed));
  });
});
it('opens depth hold from the target depth reading by pointer and keyboard entry', () => {
  dispose = render(() => <HomePage />, host);
  buttonIn('target-depth').click();
  return vi
    .waitFor(() => {
      expect(document.querySelectorAll('.depth-adjustment input')).toHaveLength(1);
      expect(document.activeElement).toBe(document.querySelector('.depth-adjustment input'));
    })
    .then(() => {
      required<HTMLButtonElement>('.depth-editor-primary').click();
      return vi.waitFor(() => {
        expect(invokeAction).toHaveBeenCalledWith('rov.depthHold.set', 'press', true);
        expect(document.activeElement).toBe(buttonIn('target-depth'));
      });
    })
    .then(() => {
      openDesiredDepthPopup();
      return vi.waitFor(() => {
        expect(document.querySelectorAll('.depth-adjustment input')).toHaveLength(1);
      });
    });
});
it('renders a saved custom layout without adding primary widgets or changing its configuration', () => {
  const [layout] = getRovOverlay().layouts;
  if (!layout) {
    throw new Error('Default layout missing');
  }
  const widget = layout.widgets.find((item) => item.id === 'depth');
  if (!widget) {
    throw new Error('Depth widget missing');
  }
  setRovConfigStore({
    ...rovConfigStore,
    overlay: {
      activeLayoutId: 'custom',
      layouts: [
        {
          ...layout,
          id: 'custom',
          widgets: [
            { ...widget, id: 'my-target', column: 20, row: 20, options: { label: 'My target' } },
          ],
        },
      ],
    },
  });
  setDeviceLayoutId('custom');
  const saved = JSON.stringify(getRovOverlay());
  dispose = render(() => <HomePage />, host);
  expect(host.querySelectorAll('[data-widget-id]')).toHaveLength(1);
  expect(host.querySelector('[data-widget-id="my-target"]')).not.toBeNull();
  expect(JSON.stringify(getRovOverlay())).toBe(saved);
});

it('does not suppress piloting inputs for keyboard target entry when the layout has no target widget', () => {
  setRovConfigStore({
    ...rovConfigStore,
    overlay: {
      activeLayoutId: 'empty',
      layouts: [{ ...createDefaultOverlayLayout('Empty'), id: 'empty', widgets: [] }],
    },
  });
  setDeviceLayoutId('empty');
  dispose = render(() => <HomePage />, host);
  openDesiredDepthPopup();
  expect(desiredDepthPopupStore.isOpen).toBe(false);
  expect(isInputSuppressed()).toBe(false);
});

const surge = (): number | undefined => {
  vi.advanceTimersByTime(DIRECTION_VECTOR_SEND_INTERVAL_MS);
  const last = vi.mocked(sendDirectionVector).mock.lastCall;
  return last && last[0][0];
};
it('keeps a held stick during camera and HUD updates and releases it when the pad moves', () => {
  vi.useFakeTimers();
  mountCockpit(true);
  const stick = required('.touch-cluster--move .touch-stick');
  stick.setPointerCapture = vi.fn();
  stick.hasPointerCapture = (): boolean => true;
  stick.releasePointerCapture = vi.fn();
  const rect = new DOMRect(0, 0, 100, 100);
  const bounds = vi.spyOn(stick, 'getBoundingClientRect').mockReturnValue(rect);
  const pointer = (type: string): void => {
    stick.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 1, clientX: 50, clientY: 10 }),
    );
  };
  pointer('pointerdown');
  expect(surge()).toBe(1);
  for (let value = 70; value < 80; value += 1) {
    receiveCapabilitySamples({
      version: 1,
      samples: [{ id: 'rov.batteryPercentage', sequence: value, timestamp: 0, ageMs: 0, value }],
    });
    pointer('pointermove');
  }
  expect(required('[data-widget-id="battery"]').textContent).toContain('79');
  globalThis.dispatchEvent(new Event('resize'));
  expect(surge()).toBe(1);
  bounds.mockReturnValue(new DOMRect(100, 0, 100, 100));
  globalThis.dispatchEvent(new Event('resize'));
  expect(surge()).toBe(0);
  bounds.mockReturnValue(rect);
  pointer('pointerdown');
  expect(surge()).toBe(1);
  globalThis.dispatchEvent(new Event('blur'));
  expect(surge()).toBe(0);
  pointer('pointerdown');
  pointer('pointercancel');
  expect(surge()).toBe(0);
});
