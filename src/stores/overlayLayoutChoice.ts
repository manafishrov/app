import { createSignal } from 'solid-js';

const STORAGE_KEY = 'manafish:overlay-layout';
const [undef] = [] as undefined[];

const readChoice = (): string | undefined => {
  try {
    return globalThis.localStorage.getItem(STORAGE_KEY) ?? undef;
  } catch {
    return undef;
  }
};

/**
 * The layout this device shows. Layouts are stored on the ROV, but which one is
 * on screen is each device's own choice: a phone can watch while a laptop pilots.
 */
const [deviceLayoutId, setDeviceLayoutIdSignal] = createSignal(readChoice());

export const setDeviceLayoutId = (layoutId: string): void => {
  setDeviceLayoutIdSignal(layoutId);
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, layoutId);
  } catch {
    // Without storage the choice still holds until the app closes.
  }
};

export { deviceLayoutId };
