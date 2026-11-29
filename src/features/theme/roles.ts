import * as m from '@/paraglide/messages';

export type ThemeAppearance = 'light' | 'dark';

/** Every colour a theme sets, and the CSS variable it drives. */
export const THEME_VARIABLES = {
  background: '--background',
  foreground: '--foreground',
  card: '--card',
  popover: '--popover',
  primary: '--primary',
  primaryForeground: '--primary-foreground',
  secondary: '--secondary',
  secondaryForeground: '--secondary-foreground',
  muted: '--muted',
  mutedForeground: '--muted-foreground',
  accent: '--accent',
  accentForeground: '--accent-foreground',
  border: '--border',
  input: '--input',
  ring: '--ring',
  sidebar: '--sidebar',
  sidebarForeground: '--sidebar-foreground',
  sidebarAccent: '--sidebar-accent',
  sidebarAccentForeground: '--sidebar-accent-foreground',
  sidebarBorder: '--sidebar-border',
  destructive: '--destructive',
  destructiveForeground: '--destructive-foreground',
  warning: '--warning',
  warningForeground: '--warning-foreground',
  success: '--success',
  successForeground: '--success-foreground',
  info: '--info',
  infoForeground: '--info-foreground',
  instrument: '--instrument',
  instrumentBackground: '--instrument-background',
  instrumentForeground: '--instrument-foreground',
  instrumentMuted: '--instrument-muted',
  instrumentBorder: '--instrument-border',
  instrumentActive: '--instrument-active',
  instrumentWarning: '--instrument-warning',
  instrumentCritical: '--instrument-critical',
} as const;

export type ThemeRole = keyof typeof THEME_VARIABLES;
export type ThemeColors = Readonly<Record<ThemeRole, string>>;

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.keys of a const record.
export const THEME_ROLES = Object.keys(THEME_VARIABLES) as ThemeRole[];

/**
 * Colours edited as one. Setting the family's colour sets every surface in it
 * and picks readable text for each foreground that sits on it.
 */
export type ThemeFamily = {
  id: string;
  label: () => string;
  role: ThemeRole;
  surfaces?: readonly ThemeRole[];
  foregrounds?: readonly ThemeRole[];
};
export type ThemeFamilyGroup = { id: string; title: () => string; families: ThemeFamily[] };

export const THEME_FAMILY_GROUPS: ThemeFamilyGroup[] = [
  {
    id: 'foundation',
    title: () => m.theme_group_foundation(),
    families: [
      { id: 'background', label: () => m.theme_role_background(), role: 'background' },
      { id: 'surface', label: () => m.theme_role_surface(), role: 'card' },
      { id: 'overlay', label: () => m.theme_role_overlay(), role: 'popover' },
      { id: 'text', label: () => m.theme_role_text(), role: 'foreground' },
      { id: 'muted-text', label: () => m.theme_role_muted_text(), role: 'mutedForeground' },
      { id: 'border', label: () => m.theme_role_border(), role: 'border' },
      { id: 'input', label: () => m.theme_role_input(), role: 'input' },
    ],
  },
  {
    id: 'brand',
    title: () => m.theme_group_brand(),
    families: [
      {
        id: 'accent',
        label: () => m.theme_role_accent(),
        role: 'primary',
        foregrounds: ['primaryForeground'],
      },
      { id: 'focus', label: () => m.theme_role_focus(), role: 'ring' },
      {
        id: 'subtle-surface',
        label: () => m.theme_role_subtle_surface(),
        role: 'secondary',
        surfaces: ['muted'],
        foregrounds: ['secondaryForeground'],
      },
      {
        id: 'highlight-surface',
        label: () => m.theme_role_highlight_surface(),
        role: 'accent',
        foregrounds: ['accentForeground'],
      },
    ],
  },
  {
    id: 'sidebar',
    title: () => m.theme_group_sidebar(),
    families: [
      {
        id: 'sidebar-background',
        label: () => m.theme_role_sidebar_background(),
        role: 'sidebar',
        foregrounds: ['sidebarForeground'],
      },
      {
        id: 'sidebar-selection',
        label: () => m.theme_role_sidebar_selection(),
        role: 'sidebarAccent',
        foregrounds: ['sidebarAccentForeground'],
      },
      { id: 'sidebar-border', label: () => m.theme_role_sidebar_border(), role: 'sidebarBorder' },
    ],
  },
  {
    id: 'status',
    title: () => m.theme_group_status(),
    families: [
      {
        id: 'error',
        label: () => m.theme_role_error(),
        role: 'destructive',
        foregrounds: ['destructiveForeground'],
      },
      {
        id: 'warning',
        label: () => m.theme_role_warning(),
        role: 'warning',
        foregrounds: ['warningForeground'],
      },
      {
        id: 'success',
        label: () => m.theme_role_success(),
        role: 'success',
        foregrounds: ['successForeground'],
      },
      {
        id: 'info',
        label: () => m.theme_role_info(),
        role: 'info',
        foregrounds: ['infoForeground'],
      },
    ],
  },
  {
    id: 'cockpit',
    title: () => m.theme_group_cockpit(),
    families: [
      {
        id: 'cockpit-background',
        label: () => m.theme_role_cockpit_background(),
        role: 'instrumentBackground',
      },
      {
        id: 'instrument-surface',
        label: () => m.theme_role_instrument_surface(),
        role: 'instrument',
      },
      {
        id: 'instrument-text',
        label: () => m.theme_role_instrument_text(),
        role: 'instrumentForeground',
      },
      {
        id: 'instrument-muted-text',
        label: () => m.theme_role_instrument_muted_text(),
        role: 'instrumentMuted',
      },
      {
        id: 'instrument-line',
        label: () => m.theme_role_instrument_line(),
        role: 'instrumentBorder',
      },
      {
        id: 'instrument-active',
        label: () => m.theme_role_instrument_active(),
        role: 'instrumentActive',
      },
      {
        id: 'instrument-warning',
        label: () => m.theme_role_instrument_warning(),
        role: 'instrumentWarning',
      },
      {
        id: 'instrument-critical',
        label: () => m.theme_role_instrument_critical(),
        role: 'instrumentCritical',
      },
    ],
  },
];
