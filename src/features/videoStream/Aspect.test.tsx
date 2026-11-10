// @vitest-environment happy-dom
/* oxlint-disable no-magic-numbers -- Video dimension fixtures. */
/* oxlint-disable max-statements -- Follow one video through metadata, resize and replacement. */
import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';

import { rovConfigStore, setRovConfigStore } from '@/stores/rovConfig';

import { useVideoAspect } from './aspect';

const host = document.createElement('div');
const original = { ...rovConfigStore.camera };
let dispose = (): void => {
  host.replaceChildren();
};
afterEach(() => {
  dispose();
  setRovConfigStore({ ...rovConfigStore, camera: original });
});
const dimensions = (video: HTMLVideoElement, width: number, height: number): void => {
  Object.defineProperties(video, {
    videoWidth: { configurable: true, value: width },
    videoHeight: { configurable: true, value: height },
  });
};
it('uses configuration until metadata, reacts to resize, and resets for a replacement source', () => {
  const video = document.createElement('video');
  dispose = render(() => {
    const aspect = useVideoAspect(video);
    return <output>{aspect()}</output>;
  }, host);
  expect(Number(host.textContent)).toBe(original.width / original.height);
  dimensions(video, 1920, 1080);
  video.dispatchEvent(new Event('loadedmetadata'));
  expect(Number(host.textContent)).toBe(16 / 9);
  setRovConfigStore({ ...rovConfigStore, camera: { ...original, width: 800, height: 600 } });
  expect(Number(host.textContent)).toBe(16 / 9);
  dimensions(video, 1000, 1000);
  video.dispatchEvent(new Event('resize'));
  expect(Number(host.textContent)).toBe(1);
  video.dispatchEvent(new Event('emptied'));
  expect(Number(host.textContent)).toBe(4 / 3);
  dimensions(video, 720, 1280);
  video.dispatchEvent(new Event('loadedmetadata'));
  expect(Number(host.textContent)).toBe(9 / 16);
  video.dispatchEvent(new Event('loadstart'));
  expect(Number(host.textContent)).toBe(4 / 3);
});
it('reads existing metadata on preview mount and removes listeners on unmount', () => {
  const video = document.createElement('video');
  dimensions(video, 2560, 1080);
  const remove = vi.spyOn(video, 'removeEventListener');
  dispose = render(() => {
    const aspect = useVideoAspect(video);
    return <output>{aspect()}</output>;
  }, host);
  expect(Number(host.textContent)).toBe(2560 / 1080);
  dispose();
  for (const event of ['loadedmetadata', 'resize', 'emptied', 'loadstart']) {
    expect(remove).toHaveBeenCalledWith(event, expect.any(Function));
  }
});
