/*
 * A binding is saved while its key is still held. Without this, the key's
 * repeats and release would then reach the page: Space scrolls it, and its
 * release clicks the focused capture button, which starts a new capture.
 * Each held key is swallowed until it is released. Leaving the window ends
 * it too, since the release then never arrives and piloting ignores
 * swallowed keys.
 */
export const swallowUntilReleased = (codes: Iterable<string>): void => {
  const held = new Set(codes);
  if (held.size === 0) {
    return;
  }
  const listening = new AbortController();
  const options = { capture: true, signal: listening.signal };
  globalThis.addEventListener(
    'keydown',
    (event) => {
      if (held.has(event.code)) {
        event.preventDefault();
      }
    },
    options,
  );
  globalThis.addEventListener(
    'keyup',
    (event) => {
      if (!held.delete(event.code)) {
        return;
      }
      event.preventDefault();
      if (held.size === 0) {
        listening.abort();
      }
    },
    options,
  );
  globalThis.addEventListener(
    'blur',
    () => {
      listening.abort();
    },
    options,
  );
};
