import { createSignal } from 'solid-js';

/** Whether the cockpit draws its instruments over the camera. Shared by the
 * cockpit and the view menu, which sits in the desktop title bar. */
const [instrumentsShown, setInstrumentsShown] = createSignal(true);

export const toggleInstruments = (): void => {
  setInstrumentsShown((shown) => !shown);
};

export { instrumentsShown };
