import type { ControlsTab } from '../input/controlsTab';
import type { SidebarItem } from '../settingsSections';

/**
 * One searchable setting. The page renders it inside a `SettingAnchor` with the
 * same id, and with the same label and description messages; the drift test
 * renders every settings page and fails when the two disagree.
 */
export type SettingEntry = {
  id: string;
  to: SidebarItem['to'];
  label: () => string;
  description?: () => string;
  /** Other words the setting shows, such as table columns or buttons. */
  terms?: readonly (() => string)[];
  /** The part of the page it sits in, shown after the page name. */
  group?: () => string;
  /** A heading over several settings: search reveals it without focusing a control. */
  section?: boolean;
  /** The Controls tab it lives on. */
  tab?: ControlsTab;
  /** Revealed instead while this setting is hidden, such as behind a switch that is off. */
  fallback?: string;
  /** False where the setting does not exist, such as touch controls without a touch screen. */
  available?: boolean;
  /** Only rendered while the ROV is connected, such as what is installed on it. */
  requiresConnection?: boolean;
};

type PageEntry = Omit<SettingEntry, 'to'>;

export const onPage = <const Entries extends readonly PageEntry[]>(
  to: SidebarItem['to'],
  entries: Entries,
): (Entries[number] & { to: SidebarItem['to'] })[] => entries.map((entry) => ({ ...entry, to }));
