import type { ThemeAppearance, ThemeColors } from './roles';

/** Instruments are drawn over video on near-opaque panels, light or dark with the theme. */
const COCKPIT_COLORS = {
  light: {
    instrument: '#ffffff',
    instrumentBackground: '#f1f1f3',
    instrumentForeground: '#18181b',
    instrumentMuted: '#52525b',
    instrumentBorder: '#a1a1aa',
    instrumentActive: '#1f8a52',
    instrumentWarning: '#875b12',
    instrumentCritical: '#b73832',
  },
  dark: {
    instrument: '#18181b',
    instrumentBackground: '#09090b',
    instrumentForeground: '#fafafa',
    instrumentMuted: '#b4b4bd',
    instrumentBorder: '#5a5a63',
    instrumentActive: '#5fcf8e',
    instrumentWarning: '#e8bb68',
    instrumentCritical: '#f28c7e',
  },
} as const;

export const LIGHT_STATUS = {
  destructive: '#b73832',
  destructiveForeground: '#ffffff',
  warning: '#875b12',
  warningForeground: '#ffffff',
  success: '#356b50',
  successForeground: '#ffffff',
  info: '#366b87',
  infoForeground: '#ffffff',
} as const;

export const DARK_STATUS = {
  destructive: '#f28c7e',
  destructiveForeground: '#341913',
  warning: '#e8bb68',
  warningForeground: '#30230c',
  success: '#91c5a1',
  successForeground: '#152d1d',
  info: '#a0c7dc',
  infoForeground: '#152b37',
} as const;

/** The colours `@manafishrov/ui` ships, which the Manafish theme leaves untouched. */
export const STANDARD_COLORS: Record<ThemeAppearance, ThemeColors> = {
  light: {
    background: '#fafafa',
    foreground: '#18181b',
    card: '#ffffff',
    popover: '#ffffff',
    primary: '#2563eb',
    primaryForeground: '#ffffff',
    secondary: '#ececef',
    secondaryForeground: '#27272a',
    muted: '#f1f1f3',
    mutedForeground: '#5f5f6a',
    accent: '#e6e6ea',
    accentForeground: '#18181b',
    border: '#dedee3',
    input: '#8b8b96',
    ring: '#2563eb',
    sidebar: '#f2f2f4',
    sidebarForeground: '#3f3f46',
    sidebarAccent: '#e2e2e7',
    sidebarAccentForeground: '#18181b',
    sidebarBorder: '#dedee3',
    ...LIGHT_STATUS,
    ...COCKPIT_COLORS.light,
  },
  dark: {
    background: '#0c0c0e',
    foreground: '#fafafa',
    card: '#18181b',
    popover: '#1d1d21',
    primary: '#2563eb',
    primaryForeground: '#ffffff',
    secondary: '#27272b',
    secondaryForeground: '#fafafa',
    muted: '#1f1f23',
    mutedForeground: '#a1a1aa',
    accent: '#2e2e33',
    accentForeground: '#fafafa',
    border: '#2e2e33',
    input: '#71717a',
    ring: '#60a5fa',
    sidebar: '#111113',
    sidebarForeground: '#d4d4d8',
    sidebarAccent: '#27272b',
    sidebarAccentForeground: '#fafafa',
    sidebarBorder: '#27272b',
    ...DARK_STATUS,
    ...COCKPIT_COLORS.dark,
  },
};
