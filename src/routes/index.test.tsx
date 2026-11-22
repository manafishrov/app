// @vitest-environment happy-dom
/* oxlint-disable no-magic-numbers -- Pixel fixtures. */
/* oxlint-disable max-statements -- Keep the complete scene interaction in one test. */
import type * as SolidRouter from '@tanstack/solid-router';
import type { Component, JSXElement } from 'solid-js';

import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { receiveCapabilityCatalog, resetCapabilities } from '@/stores/capabilities';
import { setConnectionStatusStore } from '@/stores/connectionStatus';
import { desiredDepthPopupStore, openDesiredDepthPopup } from '@/stores/desiredDepthPopup';
import { setDetectionStore } from '@/stores/detection';
import catalog from '@/stores/fixtures/capabilityCatalog.json';
import { isInputSuppressed } from '@/stores/inputState';
import { createDefaultOverlayConfig, createDefaultOverlayLayout } from '@/stores/overlayDefaults';
import { setDeviceLayoutId } from '@/stores/overlayLayoutChoice';
import { rovConfigStore, setRovConfigStore } from '@/stores/rovConfig';
import { getRovOverlay } from '@/stores/rovOverlay';
import { invokeAction } from '@/tauri/capabilities';

import { Route } from './index';

const platform = vi.hoisted(() => ({ isMobile: false }));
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
vi.mock('@/features/cockpit/SceneTools', () => ({
  SceneTools: (props: { toggle: () => void }): JSXElement => (
    <div class='scene-tools'>
      <button onClick={props.toggle}>Show diagnostics</button>
    </div>
  ),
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
vi.mock('@/features/touchControls', () => ({
  TouchControls: (): JSXElement => <div data-testid='touch-controls' />,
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
  const primary = new Set([
    'rov.depth',
    'rov.desiredDepth',
    'rov.batteryPercentage',
    'rov.autoStabilization',
    'rov.depthHold',
  ]);
  receiveCapabilityCatalog({
    ...catalog,
    readings: catalog.readings.filter((reading) => primary.has(reading.id)),
    samples: catalog.samples.filter((sample) => primary.has(sample.id)),
  });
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
});

const cameraFrame = (): Element => {
  const frame = host.querySelector('[data-camera-frame]');
  if (!frame) {
    throw new Error('Camera frame missing');
  }
  return frame;
};

const sizeOverlay = (frame: Element): void => {
  const canvas = frame.querySelector('canvas');
  if (!canvas) {
    throw new Error('Detection overlay missing from camera frame');
  }
  Object.defineProperties(canvas, {
    clientWidth: { configurable: true, value: 640 },
    clientHeight: { configurable: true, value: 480 },
  });
};

it.each([
  { name: 'mobile', mobile: true },
  { name: 'desktop', mobile: false },
])('draws detections over the camera view on $name', ({ mobile }) => {
  platform.isMobile = mobile;
  dispose = render(() => <HomePage />, host);

  const frame = cameraFrame();
  expect(frame.querySelector('video')).not.toBeNull();
  const initialConfig = JSON.stringify(getRovOverlay());
  const primaryIds = ['connection-status', 'battery', 'stabilization', 'depth'];
  for (const id of primaryIds) {
    expect(frame.querySelector(`[data-widget-id="${id}"]`)).not.toBeNull();
  }
  expect(frame.querySelectorAll('[data-widget-id]')).toHaveLength(
    createDefaultOverlayLayout('Piloting').widgets.length,
  );
  expect(host.querySelector('.cockpit-instruments, .cockpit-modes, .cockpit-hud')).toBeNull();
  expect(JSON.stringify(getRovOverlay())).toBe(initialConfig);
  sizeOverlay(frame);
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
  expect(host.querySelector('[data-testid="touch-controls"]') !== null).toBe(mobile);
});

const buttonIn = (id: string): HTMLButtonElement => {
  const button = host.querySelector<HTMLButtonElement>(`[data-widget-id="${id}"] button`);
  if (!button) {
    throw new Error(`Missing existing widget control: ${id}`);
  }
  return button;
};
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
      const primary = document.querySelector<HTMLButtonElement>('.depth-editor-primary');
      if (!primary) {
        throw new Error('Primary depth hold action missing');
      }
      primary.click();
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
  const target = host.querySelector('[data-widget-id="my-target"]');
  expect(target).not.toBeNull();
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
