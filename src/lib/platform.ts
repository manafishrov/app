/*
 * Tauri sets TAURI_ENV_PLATFORM while running the frontend dev/build command,
 * so platform checks resolve at build time and desktop-only code is dropped
 * from mobile bundles.
 */
const platform: unknown = import.meta.env['TAURI_ENV_PLATFORM'];

export const isMobile = platform === 'android' || platform === 'ios';

export const isAndroid = platform === 'android';

export const isIOS = platform === 'ios';

/*
 * Phones and tablets, and desktops with a touch screen, can show on-screen
 * sticks. WebKitGTK reports no touch points even with a touch screen, but does
 * report a coarse pointer, so a desktop counts when either says so.
 */
export const hasTouchScreen =
  isMobile ||
  navigator.maxTouchPoints > 0 ||
  (typeof globalThis.matchMedia === 'function' &&
    globalThis.matchMedia('(any-pointer: coarse)').matches);
