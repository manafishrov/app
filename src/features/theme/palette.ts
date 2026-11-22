/* oxlint-disable no-magic-numbers -- lightness steps and contrast targets of the palette */
import { foregroundOn, hexToOklch, isDarkColor, oklchToHex, readableOn, type Oklch } from './color';
import {
  THEME_ROLES,
  type ThemeAppearance,
  type ThemeColors,
  type ThemeFamily,
  type ThemeRole,
} from './roles';

/** The cockpit is drawn over video, so it looks the same in light and dark. */
export const COCKPIT_COLORS = {
  instrument: '#161b1d',
  instrumentBackground: '#0e1315',
  instrumentForeground: '#f3f4ec',
  instrumentMuted: '#bac3c3',
  instrumentBorder: '#556267',
  instrumentActive: '#5fcf8e',
  instrumentWarning: '#e8bb68',
  instrumentCritical: '#f28c7e',
} as const;

const LIGHT_STATUS = {
  destructive: '#b73832',
  destructiveForeground: '#ffffff',
  warning: '#875b12',
  warningForeground: '#ffffff',
  success: '#356b50',
  successForeground: '#ffffff',
  info: '#366b87',
  infoForeground: '#ffffff',
} as const;

const DARK_STATUS = {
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
    background: '#f5f5f2',
    foreground: '#252a2b',
    card: '#ffffff',
    popover: '#ffffff',
    primary: '#303739',
    primaryForeground: '#f9faf6',
    secondary: '#e6e9e7',
    secondaryForeground: '#303739',
    muted: '#eceeeb',
    mutedForeground: '#60696a',
    accent: '#e2e6e3',
    accentForeground: '#252a2b',
    border: '#d4d9d7',
    input: '#8b9695',
    ring: '#597c8e',
    sidebar: '#eceeea',
    sidebarForeground: '#424b4d',
    sidebarAccent: '#dde3df',
    sidebarAccentForeground: '#252a2b',
    sidebarBorder: '#d4d9d7',
    ...LIGHT_STATUS,
    ...COCKPIT_COLORS,
  },
  dark: {
    background: '#191e20',
    foreground: '#eff1ed',
    card: '#22292b',
    popover: '#272f31',
    primary: '#e5eae6',
    primaryForeground: '#202829',
    secondary: '#303b3e',
    secondaryForeground: '#e5eae6',
    muted: '#293235',
    mutedForeground: '#b0babb',
    accent: '#354246',
    accentForeground: '#eff1ed',
    border: '#3b484c',
    input: '#6f8085',
    ring: '#a0c7dc',
    sidebar: '#151b1d',
    sidebarForeground: '#c0cacc',
    sidebarAccent: '#303d40',
    sidebarAccentForeground: '#eff1ed',
    sidebarBorder: '#344146',
    ...DARK_STATUS,
    ...COCKPIT_COLORS,
  },
};

const TEXT_CONTRAST = 9;
const MUTED_TEXT_CONTRAST = 4.8;
const SURFACE_TEXT_CONTRAST = 7;
const EDGE_CONTRAST = 3;

type Seeds = {
  canvas: Oklch;
  accent: Oklch;
  dark: boolean;
  /** Hue and chroma of plain surfaces: the background's own tint when it has one. */
  hue: number;
  tint: number;
  /** Hue of surfaces that carry the accent, such as a selected row. */
  accentHue: number;
};

const GREY_CHROMA = 0.012;

const readSeeds = (canvasHex: string, accentHex: string): Seeds => {
  const canvas = hexToOklch(canvasHex);
  const accent = hexToOklch(accentHex);
  // A grey has no hue of its own, so it borrows the other seed's.
  const accentHue = accent.chroma < GREY_CHROMA ? canvas.hue : accent.hue;
  const tinted = canvas.chroma >= GREY_CHROMA;
  return {
    canvas,
    accent,
    dark: isDarkColor(canvasHex),
    hue: tinted ? canvas.hue : accentHue,
    tint: tinted
      ? Math.min(0.045, canvas.chroma)
      : Math.min(0.03, Math.max(0.006, accent.chroma * 0.18)),
    accentHue,
  };
};

/** A surface a set lightness away from the background; positive is lighter. */
const surfaceAt = (seeds: Seeds, delta: number, tone: Partial<Tone> = {}): string =>
  oklchToHex({
    lightness: Math.min(0.995, Math.max(0.04, seeds.canvas.lightness + delta)),
    chroma: tone.chroma ?? seeds.tint,
    hue: tone.hue ?? seeds.hue,
  });

type Tone = { chroma: number; hue: number };

/** Surfaces step towards the text: lighter on dark backgrounds, darker on light ones. */
const raisedAt = (
  seeds: Seeds,
  [dark, light]: readonly [dark: number, light: number],
  tone: Partial<Tone> = {},
): string => surfaceAt(seeds, seeds.dark ? dark : -light, tone);

/** The tone of a surface that hints at the accent, at a share of the accent's chroma. */
const accentTone = (seeds: Seeds, share: number, max: number): Tone => ({
  chroma: Math.max(seeds.tint, Math.min(max, seeds.accent.chroma * share)),
  hue: seeds.accentHue,
});

const textFor = (seeds: Seeds, surface: string, contrast: number): string =>
  readableOn(
    {
      lightness: seeds.dark ? 0.95 : 0.22,
      chroma: Math.min(0.03, seeds.tint),
      hue: seeds.hue,
    },
    surface,
    contrast,
  );

const mutedTextFor = (seeds: Seeds, surface: string): string =>
  readableOn(
    { lightness: seeds.dark ? 0.78 : 0.5, chroma: seeds.tint, hue: seeds.hue },
    surface,
    MUTED_TEXT_CONTRAST,
  );

const edgeFor = (seeds: Seeds, surface: string): string =>
  readableOn(
    { lightness: seeds.canvas.lightness, chroma: seeds.tint * 1.5, hue: seeds.hue },
    surface,
    EDGE_CONTRAST,
  );

const deriveSurfaces = (
  seeds: Seeds,
): Pick<ThemeColors, 'card' | 'popover' | 'secondary' | 'muted' | 'accent' | 'border'> => ({
  // Cards and menus sit above the page, so they are lighter in both appearances.
  card: surfaceAt(seeds, seeds.dark ? 0.045 : 0.035),
  popover: surfaceAt(seeds, seeds.dark ? 0.065 : 0.035),
  secondary: raisedAt(seeds, [0.115, 0.05], accentTone(seeds, 0.3, 0.05)),
  muted: raisedAt(seeds, [0.08, 0.03]),
  accent: raisedAt(seeds, [0.14, 0.065], accentTone(seeds, 0.4, 0.06)),
  border: raisedAt(seeds, [0.17, 0.11]),
});

const deriveSidebar = (
  seeds: Seeds,
): Pick<
  ThemeColors,
  'sidebar' | 'sidebarForeground' | 'sidebarAccent' | 'sidebarAccentForeground' | 'sidebarBorder'
> => {
  const sidebar = surfaceAt(seeds, seeds.dark ? -0.015 : -0.03);
  const sidebarAccent = raisedAt(seeds, [0.12, 0.085], accentTone(seeds, 0.4, 0.06));
  return {
    sidebar,
    sidebarForeground: readableOn(
      { lightness: seeds.dark ? 0.83 : 0.4, chroma: seeds.tint, hue: seeds.hue },
      sidebar,
      SURFACE_TEXT_CONTRAST,
    ),
    sidebarAccent,
    sidebarAccentForeground: textFor(seeds, sidebarAccent, SURFACE_TEXT_CONTRAST),
    sidebarBorder: raisedAt(seeds, [0.15, 0.11]),
  };
};

/**
 * A whole palette from two colours: the page background and the accent used for
 * primary actions. Text and edges are solved for contrast against the surfaces
 * they sit on. The cockpit keeps its own colours so instruments stay readable
 * over video.
 */
export const deriveThemeColors = (canvasHex: string, accentHex: string): ThemeColors => {
  const seeds = readSeeds(canvasHex, accentHex);
  const background = oklchToHex(seeds.canvas);
  const primary = oklchToHex(seeds.accent);
  const surfaces = deriveSurfaces(seeds);
  return {
    background,
    foreground: textFor(seeds, background, TEXT_CONTRAST),
    ...surfaces,
    primary,
    primaryForeground: foregroundOn(primary),
    secondaryForeground: textFor(seeds, surfaces.secondary, SURFACE_TEXT_CONTRAST),
    mutedForeground: mutedTextFor(seeds, surfaces.muted),
    accentForeground: textFor(seeds, surfaces.accent, SURFACE_TEXT_CONTRAST),
    input: edgeFor(seeds, background),
    ring: readableOn(seeds.accent, background, EDGE_CONTRAST),
    ...deriveSidebar(seeds),
    ...(seeds.dark ? DARK_STATUS : LIGHT_STATUS),
    ...COCKPIT_COLORS,
  };
};

/** Keeps the cockpit colours of an existing palette when the rest is derived again. */
export const rederiveThemeColors = (
  current: ThemeColors,
  canvasHex: string,
  accentHex: string,
): ThemeColors => {
  const derived: Record<ThemeRole, string> = { ...deriveThemeColors(canvasHex, accentHex) };
  for (const role of THEME_ROLES) {
    if (role.startsWith('instrument')) {
      derived[role] = current[role];
    }
  }
  return derived;
};

/** Whether a palette is exactly what its background and accent derive. */
export const isDerivedPalette = (colors: ThemeColors): boolean => {
  const derived = rederiveThemeColors(colors, colors.background, colors.primary);
  return THEME_ROLES.every((role) => derived[role] === colors[role]);
};

/** Sets a family's colour, its matching surfaces, and readable text on top of it. */
export const applyFamilyColor = (
  colors: ThemeColors,
  family: ThemeFamily,
  value: string,
): ThemeColors => {
  const next: Record<ThemeRole, string> = { ...colors, [family.role]: value };
  for (const role of family.surfaces ?? []) {
    next[role] = value;
  }
  for (const role of family.foregrounds ?? []) {
    next[role] = foregroundOn(value);
  }
  return next;
};
