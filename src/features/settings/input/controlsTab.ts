import { hasTouchScreen, isMobile } from '@/lib/platform';

export type ControlsTab = 'touch' | 'gamepad' | 'keyboard';

export const CONTROLS_TABS: readonly ControlsTab[] = hasTouchScreen
  ? ['touch', 'gamepad', 'keyboard']
  : ['gamepad', 'keyboard'];

/* Opens on the usual input for the device: the sticks on phones and tablets,
   a controller on desktops. Kept for the session, so returning to Controls
   reopens the last tab. Settings search also sets it to open a binding's tab. */
const [controlsTab, setControlsTab] = createSignal<ControlsTab>(isMobile ? 'touch' : 'gamepad');

export { controlsTab, setControlsTab };
