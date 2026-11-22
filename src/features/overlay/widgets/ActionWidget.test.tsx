// @vitest-environment happy-dom
import { render } from 'solid-js/web';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { receiveCapabilityCatalog, resetCapabilities } from '@/stores/capabilities';
import {
  OverlayAnchor,
  type OverlayWidget,
  type OverlayWidgetOptions,
} from '@/stores/overlayTypes';

import { ActionWidget } from './ActionWidget';

const transport = vi.hoisted(() => ({ invoke: vi.fn(() => Promise.resolve()) }));
vi.mock('@/tauri/capabilities', () => ({ invokeAction: transport.invoke }));
vi.mock('@/lib/log', () => ({ logError: vi.fn(), logWarn: vi.fn() }));

const host = document.createElement('div');
let dispose = (): void => {
  host.replaceChildren();
};

const button = (options: OverlayWidgetOptions): HTMLButtonElement => {
  const widget: OverlayWidget = {
    id: 'lights',
    type: 'capability',
    column: 1,
    row: 1,
    columnSpan: 8,
    rowSpan: 4,
    anchor: OverlayAnchor.center,
    options: { sourceId: 'lights.toggle', sourceKind: 'action', ...options },
  };
  dispose = render(() => <ActionWidget widget={widget} />, host);
  const element = host.querySelector('button');
  if (!element) {
    throw new Error('Action button missing');
  }
  return element;
};

const publishCatalog = (declaredIcon: string | null): void => {
  receiveCapabilityCatalog({
    version: 1,
    customActions: [
      { id: 'lights', name: 'Lights', description: '', enabled: true, status: 'running' },
    ],
    readings: [],
    actions: [
      {
        id: 'lights.toggle',
        name: 'Toggle',
        inputType: 'none',
        modes: ['once'],
        mode: 'once',
        intervalMs: 250,
        customActionId: 'lights',
        icon: declaredIcon,
      },
    ],
  });
};

beforeEach(() => {
  document.body.append(host);
  publishCatalog(null);
});

afterEach(() => {
  dispose();
  host.remove();
  resetCapabilities();
});

it('shows its icon beside its label', () => {
  const element = button({ label: 'Lights', icon: 'light' });

  expect(element.querySelector('.overlay-action-icon')).not.toBeNull();
  expect(element.textContent).toBe('Lights');
});

it('shows only the icon when the label is cleared, and keeps a name for assistive technology', () => {
  const element = button({ label: '', icon: 'light' });

  expect(element.querySelector('.overlay-action-icon')).not.toBeNull();
  expect(element.querySelector('.overlay-action-label')).toBeNull();
  expect(element.getAttribute('aria-label')).toBe('lights.toggle');
});

it('never renders an empty button: without an icon a cleared label falls back to the action id', () => {
  const element = button({ label: '' });

  expect(element.querySelector('.overlay-action-icon')).toBeNull();
  expect(element.textContent).toBe('lights.toggle');
});

it('ignores an icon name this app does not have', () => {
  const element = button({ label: 'Lights', icon: 'from-a-newer-app' });

  expect(element.querySelector('.overlay-action-icon')).toBeNull();
  expect(element.textContent).toBe('Lights');
});

it('looks held from a keyboard press until the key is released', () => {
  const element = button({ label: 'Lights' });

  element.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  expect(element.dataset['held']).toBe('true');
  element.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
  expect(element.dataset['held']).toBe('false');
});

it('uses the icon its script declares, unless the operator picked another', () => {
  publishCatalog('sample');
  const declared = button({ label: 'Lights' });
  expect(declared.querySelector('.overlay-action-icon')).not.toBeNull();
  dispose();

  // The declared icon lets the label be cleared, like a chosen one does.
  const iconOnly = button({ label: '' });
  expect(iconOnly.querySelector('.overlay-action-label')).toBeNull();
  expect(iconOnly.querySelector('.overlay-action-icon')).not.toBeNull();
});
