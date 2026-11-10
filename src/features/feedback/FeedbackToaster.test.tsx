// @vitest-environment happy-dom
import { toast } from '@manafishrov/ui/toaster';
import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import { closeDesiredDepthPopup, openDesiredDepthPopup } from '@/stores/desiredDepthPopup';

import { FeedbackToaster } from './FeedbackToaster';
import { feedbackMessages } from './history';
import { setFeedbackCamera } from './scene';

vi.mock('@tanstack/solid-router', () => ({
  useLocation: (): (() => { pathname: string }) => () => ({ pathname: '/' }),
}));
vi.mock('@/lib/platform', () => ({ isMobile: true }));
vi.mock('@/lib/log', () => ({ logError: vi.fn() }));
vi.mock('@/tauri/desiredDepth', () => ({
  setDesiredDepth: vi.fn<() => Promise<void>>().mockResolvedValue(),
}));
const element = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) {
    throw new Error(`Missing ${selector}`);
  }
  return found;
};
const host = document.createElement('div');
const camera = document.createElement('div');
let cleanup = (): void => {
  host.replaceChildren();
};
const WAIT_MS = 250;
const SHORT_DURATION_MS = 100;
afterEach(() => {
  toast.remove();
  cleanup();
  setFeedbackCamera(null);
  closeDesiredDepthPopup().catch(vi.fn());
  host.remove();
});
const mount = (): void => {
  document.body.append(host);
  setFeedbackCamera(camera);
  cleanup = render(() => <FeedbackToaster />, host);
};
it('queues simultaneous feedback, promotes the next message, and preserves shown feedback for inspection', () => {
  mount();
  toast.create({ id: 'first', title: 'Command failed', duration: Infinity });
  toast.create({ id: 'second', title: 'Recording interrupted', duration: Infinity });
  return vi
    .waitFor(() => {
      expect(document.querySelectorAll('.feedback-card')).toHaveLength(1);
      expect(element('.feedback-card').textContent).toContain('Command failed');
    })
    .then(() => {
      toast.remove('first');
      return vi.waitFor(() => {
        expect(document.querySelectorAll('.feedback-card')).toHaveLength(1);
        expect(element('.feedback-card').textContent).toContain('Recording interrupted');
        expect(feedbackMessages().map((message) => message.title)).toEqual(
          expect.arrayContaining(['Command failed', 'Recording interrupted']),
        );
      });
    });
});
it('keeps feedback created during target editing paused until it can be seen', () => {
  mount();
  openDesiredDepthPopup(0, 'test-widget');
  return vi
    .waitFor(() => {
      expect(element('.feedback-viewport').dataset['suspended']).toBe('true');
    })
    .then(() => {
      toast.create({
        id: 'during-editor',
        title: 'Recording interrupted',
        duration: SHORT_DURATION_MS,
      });
      return new Promise((resolve) => {
        setTimeout(resolve, WAIT_MS);
      });
    })
    .then(() => {
      expect(toast.isVisible('during-editor')).toBe(true);
      return closeDesiredDepthPopup();
    })
    .then(() =>
      vi.waitFor(() => {
        expect(element('.feedback-viewport').dataset['suspended']).toBe('false');
        expect(element('.feedback-card').textContent).toContain('Recording interrupted');
      }),
    );
});
