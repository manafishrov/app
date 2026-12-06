import { Channel, invoke } from '@tauri-apps/api/core';

import { logError } from './log';

export type NativeWindowInsets = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  imeBottom: number;
  width: number;
  /** The side with the Dynamic Island in landscape, on iOS. */
  cutout?: 'left' | 'right' | null;
};

/**
 * Android reports physical pixels; the WebView's CSS width accounts for its
 * density. In landscape iOS insets both sides for a Dynamic Island on one of
 * them, so the other side keeps clear of the rounded corners only.
 */
export const cssWindowInsets = (
  insets: NativeWindowInsets,
  cssWidth: number,
): Record<string, string> => {
  const ratio = insets.width > 0 ? cssWidth / insets.width : 0;
  const left = `${insets.left * ratio}px`;
  const right = `${insets.right * ratio}px`;
  return {
    '--safe-left': insets.cutout === 'right' ? `min(${left}, var(--corner-clearance))` : left,
    '--safe-top': `${insets.top * ratio}px`,
    '--safe-right': insets.cutout === 'left' ? `min(${right}, var(--corner-clearance))` : right,
    '--safe-bottom': `${insets.bottom * ratio}px`,
    '--keyboard-height': `${insets.imeBottom * ratio}px`,
  };
};

/** Each new document subscribes and immediately receives current insets.
 * The native side retains only this latest page's channel. */
export const trackNativeInsets = (): (() => void) => {
  const root = document.documentElement;
  let active = true;
  const channel = new Channel<NativeWindowInsets>();
  // oxlint-disable-next-line prefer-add-event-listener -- Tauri Channel exposes only onmessage.
  channel.onmessage = (insets): void => {
    if (!active) {
      return;
    }
    for (const [key, value] of Object.entries(cssWindowInsets(insets, innerWidth))) {
      root.style.setProperty(key, value);
    }
    root.toggleAttribute('data-native-keyboard', insets.imeBottom > 0);
  };
  invoke('plugin:manafish-mobile|start_window_insets', { channel }).catch(logError);
  return (): void => {
    active = false;
    for (const key of [
      '--safe-left',
      '--safe-top',
      '--safe-right',
      '--safe-bottom',
      '--keyboard-height',
    ]) {
      root.style.removeProperty(key);
    }
    delete root.dataset['nativeKeyboard'];
  };
};
