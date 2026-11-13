import { createSignal } from 'solid-js';

import { configStore } from '@/stores/config';
import { getActiveLayout } from '@/stores/overlayLayout';

/** Whether the cockpit draws its instruments over the camera. Shared by the
 * cockpit and the view menu, which sits in the desktop title bar. */
const [undef] = [] as undefined[];
const [instrumentsShown, setInstrumentsShown] = createSignal(true);

export const toggleInstruments = (): void => {
  setInstrumentsShown((shown) => !shown);
};

/** Whether the camera currently carries the recording timer: widgets are shown
 * and the active layout has the recording widget. */
export const recordingShownInScene = (): boolean => {
  const layout = getActiveLayout(configStore.overlay);
  return (
    instrumentsShown() &&
    layout !== undef &&
    layout.widgets.some((widget) => widget.type === 'recording')
  );
};

export { instrumentsShown };
