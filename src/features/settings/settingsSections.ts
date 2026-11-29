import type { Link } from '@tanstack/solid-router';
import type { Component, ComponentProps } from 'solid-js';

import BugReportIcon from '~icons/material-symbols/bug-report';
import BuildIcon from '~icons/material-symbols/build';
import DashboardCustomizeIcon from '~icons/material-symbols/dashboard-customize';
import Drone2Icon from '~icons/material-symbols/drone-2';
import ExploreIcon from '~icons/material-symbols/explore';
import ExtensionIcon from '~icons/material-symbols/extension';
import FilterCenterFocusIcon from '~icons/material-symbols/filter-center-focus';
import KeyboardIcon from '~icons/material-symbols/keyboard';
import LinkIcon from '~icons/material-symbols/link';
import MemoryIcon from '~icons/material-symbols/memory';
import PaletteIcon from '~icons/material-symbols/palette';
import PhotoCameraIcon from '~icons/material-symbols/photo-camera';
import RouterIcon from '~icons/material-symbols/router';
import SdCardIcon from '~icons/material-symbols/sd-card';
import SettingsIcon from '~icons/material-symbols/settings';
import SpeedIcon from '~icons/material-symbols/speed';
import SportsEsportsIcon from '~icons/material-symbols/sports-esports';
import SystemUpdateAltIcon from '~icons/material-symbols/system-update-alt';
import TableIcon from '~icons/material-symbols/table-chart';
import ViewInArIcon from '~icons/material-symbols/view-in-ar';

import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';
import { rovConfigStore } from '@/stores/rovConfig';

export type SidebarItem = {
  label: () => string;
  ariaLabel: () => string;
  to: NonNullable<ComponentProps<typeof Link>['to']>;
  Icon: Component<ComponentProps<'svg'>>;
};
const APPLICATION_ITEMS = [
  {
    label: (): string => m.settings_application_general(),
    ariaLabel: (): string => m.aria_labels_general_button(),
    to: '/settings',
    Icon: SettingsIcon,
  },
  {
    label: (): string => m.settings_application_appearance(),
    ariaLabel: (): string => m.aria_labels_appearance_button(),
    to: '/settings/appearance',
    Icon: PaletteIcon,
  },
  {
    label: (): string => m.settings_application_keyboard(),
    ariaLabel: (): string => m.aria_labels_keyboard_button(),
    to: '/settings/keyboard',
    Icon: KeyboardIcon,
  },
  {
    label: (): string => m.settings_application_gamepad(),
    ariaLabel: (): string => m.aria_labels_gamepad_button(),
    to: '/settings/gamepad',
    Icon: SportsEsportsIcon,
  },
  {
    label: (): string => m.settings_application_app_connection(),
    ariaLabel: (): string => m.aria_labels_app_connection_button(),
    to: '/settings/app-connection',
    Icon: LinkIcon,
  },
  {
    label: (): string => m.settings_application_detection(),
    ariaLabel: (): string => m.aria_labels_detection_button(),
    to: '/settings/detection',
    Icon: FilterCenterFocusIcon,
  },
] as const satisfies readonly SidebarItem[];

const ROV_ITEMS = [
  {
    label: (): string => m.settings_rov_system(),
    ariaLabel: (): string => m.aria_labels_system_rov_button(),
    to: '/settings/rov/system',
    Icon: Drone2Icon,
  },
  {
    label: (): string => m.settings_rov_firmware(),
    ariaLabel: (): string => m.aria_labels_firmware_rov_button(),
    to: '/settings/rov/firmware',
    Icon: SystemUpdateAltIcon,
  },
  {
    label: (): string => m.settings_rov_mcu(),
    ariaLabel: (): string => m.aria_labels_mcu_button(),
    to: '/settings/rov/mcu',
    Icon: MemoryIcon,
  },
  {
    label: (): string => m.settings_rov_calibration(),
    ariaLabel: (): string => m.aria_labels_calibration_button(),
    to: '/settings/rov/calibration',
    Icon: BuildIcon,
  },
  {
    label: (): string => m.settings_rov_regulator(),
    ariaLabel: (): string => m.aria_labels_regulator_button(),
    to: '/settings/rov/regulator',
    Icon: ExploreIcon,
  },
  {
    label: (): string => m.settings_rov_camera(),
    ariaLabel: (): string => m.aria_labels_camera_button(),
    to: '/settings/rov/camera',
    Icon: PhotoCameraIcon,
  },
  {
    label: (): string => m.settings_rov_view(),
    ariaLabel: (): string => m.aria_labels_view_button(),
    to: '/settings/rov/view',
    Icon: DashboardCustomizeIcon,
  },
  {
    label: (): string => m.settings_rov_model(),
    ariaLabel: (): string => m.aria_labels_model_button(),
    to: '/settings/rov/model',
    Icon: ViewInArIcon,
  },
  {
    label: (): string => m.settings_rov_power(),
    ariaLabel: (): string => m.aria_labels_power_button(),
    to: '/settings/rov/power',
    Icon: SpeedIcon,
  },
  {
    label: (): string => m.settings_rov_connection(),
    ariaLabel: (): string => m.aria_labels_connection_rov_button(),
    to: '/settings/rov/connection',
    Icon: RouterIcon,
  },
] as const satisfies readonly SidebarItem[];

const CUSTOM_ACTION_ITEMS = [
  {
    label: (): string => m.custom_action_scripts_title(),
    ariaLabel: (): string => m.custom_action_scripts_title(),
    to: '/settings/rov/custom-actions',
    Icon: ExtensionIcon,
  },
  {
    label: (): string => m.custom_action_scripts_csv_title(),
    ariaLabel: (): string => m.custom_action_scripts_csv_title(),
    to: '/settings/rov/csv-logging',
    Icon: TableIcon,
  },
] as const satisfies readonly SidebarItem[];

const UTILITY_ITEMS = [
  {
    label: (): string => m.settings_sd_card_title(),
    ariaLabel: (): string => m.aria_labels_sd_card_button(),
    to: '/settings/sd-card',
    Icon: SdCardIcon,
  },
  {
    label: (): string => m.settings_debug_title(),
    ariaLabel: (): string => m.aria_labels_debug_button(),
    to: '/settings/debug',
    Icon: BugReportIcon,
  },
] as const satisfies readonly SidebarItem[];

export const settingsLocationLabel = (path: string): string => {
  const normalized = path.replace(/\/$/, '');
  const item = [...APPLICATION_ITEMS, ...ROV_ITEMS, ...CUSTOM_ACTION_ITEMS, ...UTILITY_ITEMS].find(
    (entry) => entry.to.replace(/\/$/, '') === normalized,
  );
  return item ? item.label() : m.common_settings();
};

export type SettingsGroup = {
  title: string;
  items: readonly SidebarItem[];
  connectedOnly: boolean;
};
export const getSettingsGroups = (): SettingsGroup[] => [
  { title: m.settings_application_title(), items: APPLICATION_ITEMS, connectedOnly: false },
  {
    title: rovConfigStore.rovName.trim() || m.cockpit_vehicle(),
    items: ROV_ITEMS,
    connectedOnly: true,
  },
  { title: m.settings_automation_group(), items: CUSTOM_ACTION_ITEMS, connectedOnly: false },
  {
    title: m.settings_tools_group(),
    items: UTILITY_ITEMS.filter((item) => !isMobile || item.to !== '/settings/sd-card'),
    connectedOnly: false,
  },
];
