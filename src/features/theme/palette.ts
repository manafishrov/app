/* oxlint-disable no-magic-numbers -- lightness steps and contrast targets of the palette */
import { foregroundOn, hexToOklch, isDarkColor, oklchToHex, readableOn, type Oklch } from './color';
import {
  THEME_ROLES,
  type ThemeAppearance,
  type ThemeColors,
  type ThemeFamily,
  type ThemeRole,
} from './roles';

/** Instruments are drawn over video on near-opaque panels, light or dark with the theme. */
export const COCKPIT_COLORS = {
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

type CockpitRole = keyof (typeof COCKPIT_COLORS)['dark'];

/**
 * A theme's cockpit: the camera view's bars use the page background, instrument
 * panels the card surface, and their text the page's text. The lamps keep the
 * standard colours for a light or dark panel, since they carry meaning.
 */
export const cockpitColorsFor = (
  base: Pick<ThemeColors, 'background' | 'foreground' | 'mutedForeground' | 'card' | 'border'>,
  appearance: ThemeAppearance,
): Record<CockpitRole, string> => ({
  ...COCKPIT_COLORS[appearance],
  instrument: base.card,
  instrumentBackground: base.background,
  instrumentForeground: base.foreground,
  instrumentMuted: base.mutedForeground,
  instrumentBorder: base.border,
});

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
 * they sit on. The cockpit takes the same surfaces and text, so a theme reaches
 * the camera view too.
 */
export const deriveThemeColors = (canvasHex: string, accentHex: string): ThemeColors => {
  const seeds = readSeeds(canvasHex, accentHex);
  const background = oklchToHex(seeds.canvas);
  const primary = oklchToHex(seeds.accent);
  const surfaces = deriveSurfaces(seeds);
  const foreground = textFor(seeds, background, TEXT_CONTRAST);
  const mutedForeground = mutedTextFor(seeds, surfaces.muted);
  return {
    background,
    foreground,
    ...surfaces,
    primary,
    primaryForeground: foregroundOn(primary),
    secondaryForeground: textFor(seeds, surfaces.secondary, SURFACE_TEXT_CONTRAST),
    mutedForeground,
    accentForeground: textFor(seeds, surfaces.accent, SURFACE_TEXT_CONTRAST),
    input: edgeFor(seeds, background),
    ring: readableOn(seeds.accent, background, EDGE_CONTRAST),
    ...deriveSidebar(seeds),
    ...(seeds.dark ? DARK_STATUS : LIGHT_STATUS),
    ...cockpitColorsFor(
      { background, foreground, mutedForeground, card: surfaces.card, border: surfaces.border },
      seeds.dark ? 'dark' : 'light',
    ),
  };
};

/** Whether a palette is exactly what its background and accent derive. */
export const isDerivedPalette = (colors: ThemeColors): boolean => {
  const derived = deriveThemeColors(colors.background, colors.primary);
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
