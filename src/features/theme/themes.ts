import * as m from '@/paraglide/messages';

import { isHexColor } from './color';
import { deriveThemeColors, STANDARD_COLORS } from './palette';
import { THEME_ROLES, type ThemeAppearance, type ThemeColors, type ThemeRole } from './roles';

export const THEME_FILE_VERSION = 1;
export const THEME_NAME_MAX_LENGTH = 48;
export const THEME_CSS_MAX_LENGTH = 50_000;
export const STANDARD_THEME_ID = 'manafish';
export const APPEARANCES = ['light', 'dark'] as const satisfies readonly ThemeAppearance[];

/** A named set of colours for light, dark or both, with optional extra CSS. */
export type ThemeDefinition = {
  id: string;
  label: string;
  colors: Partial<Record<ThemeAppearance, ThemeColors>>;
  css?: string;
};

const [undef] = [] as undefined[];

const seeded = (
  id: string,
  label: string,
  seeds: Record<ThemeAppearance, readonly [canvas: string, accent: string]>,
): ThemeDefinition => ({
  id,
  label,
  colors: {
    light: deriveThemeColors(...seeds.light),
    dark: deriveThemeColors(...seeds.dark),
  },
});

export const STANDARD_THEME: ThemeDefinition = {
  id: STANDARD_THEME_ID,
  label: 'Manafish',
  colors: STANDARD_COLORS,
};

/** Themes that ship with the app. They cannot be edited, only duplicated. */
export const BUILT_IN_THEMES: readonly ThemeDefinition[] = [
  STANDARD_THEME,
  seeded('fjord', 'Fjord', { light: ['#f1f5f8', '#1f6f9c'], dark: ['#101b24', '#6cb8e6'] }),
  seeded('kelp', 'Kelp', { light: ['#f3f6f0', '#2f6b45'], dark: ['#121c16', '#86cf9c'] }),
  seeded('coral', 'Coral', { light: ['#faf4f0', '#b4482f'], dark: ['#201614', '#f09a7e'] }),
  seeded('abyss', 'Abyss', { light: ['#f2f1f8', '#4b3fa8'], dark: ['#0b0d1a', '#9aa2ff'] }),
];

export const isBuiltInThemeId = (id: string): boolean =>
  BUILT_IN_THEMES.some((theme) => theme.id === id);

export const themeAppearances = (theme: ThemeDefinition): ThemeAppearance[] =>
  APPEARANCES.filter((appearance) => theme.colors[appearance] !== undef);

const ID_SEPARATORS = /[^a-z0-9]+/g;
const ID_EDGES = /^-+|-+$/g;

/** A file-safe id from a theme name: lowercase letters, digits and hyphens. */
export const themeIdFromName = (name: string): string =>
  name.trim().toLowerCase().replaceAll(ID_SEPARATORS, '-').replaceAll(ID_EDGES, '');

const BLOCKED_CSS = [/@import/i, /url\(\s*(?!['"]?(?:data:|#))/i, /image-set\(/i, /expression\(/i];

/** Theme CSS may not load anything: no imports, and `url()` only for data and fragments. */
export const isSafeThemeCss = (css: string): boolean =>
  css.length <= THEME_CSS_MAX_LENGTH && !BLOCKED_CSS.some((pattern) => pattern.test(css));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isRole = (key: string): key is ThemeRole => (THEME_ROLES as string[]).includes(key);

const givenColors = (value: Record<string, unknown>): Partial<Record<ThemeRole, string>> => {
  const given: Partial<Record<ThemeRole, string>> = {};
  for (const [key, color] of Object.entries(value)) {
    if (isRole(key)) {
      if (!isHexColor(color)) {
        throw new Error(m.theme_file_error_color({ role: key }));
      }
      given[key] = color.toLowerCase();
    }
  }
  return given;
};

/**
 * Fills the colours a file leaves out: from its own background and accent when
 * it has both, otherwise from the standard palette.
 */
const completeColors = (value: unknown, appearance: ThemeAppearance): ThemeColors => {
  if (!isRecord(value)) {
    throw new Error(m.theme_file_error_colors());
  }
  const given = givenColors(value);
  const base =
    given.background !== undef && given.primary !== undef
      ? deriveThemeColors(given.background, given.primary)
      : STANDARD_COLORS[appearance];
  return { ...base, ...given };
};

const parseName = (value: unknown): string => {
  if (typeof value !== 'string' || value.trim() === '' || value.length > THEME_NAME_MAX_LENGTH) {
    throw new Error(m.theme_file_error_name({ max: THEME_NAME_MAX_LENGTH }));
  }
  return value.trim();
};

const parseCss = (value: unknown): string | undefined => {
  if (value === undef || value === '') {
    return undef;
  }
  if (typeof value !== 'string' || !isSafeThemeCss(value)) {
    throw new Error(m.theme_file_error_css());
  }
  return value;
};

const parseColors = (file: Record<string, unknown>): ThemeDefinition['colors'] => {
  const colors: ThemeDefinition['colors'] = {};
  for (const appearance of APPEARANCES) {
    if (file[appearance] !== undef) {
      colors[appearance] = completeColors(file[appearance], appearance);
    }
  }
  if (themeAppearances({ id: '', label: '', colors }).length === 0) {
    throw new Error(m.theme_file_error_appearance());
  }
  return colors;
};

/**
 * Reads a theme file. Throws an `Error` whose message can be shown to the user.
 */
export const parseThemeFile = (value: unknown): ThemeDefinition => {
  if (!isRecord(value)) {
    throw new Error(m.theme_file_error_object());
  }
  if (value['version'] !== THEME_FILE_VERSION) {
    throw new Error(m.theme_file_error_version({ version: THEME_FILE_VERSION }));
  }
  const label = parseName(value['name']);
  const id = themeIdFromName(label);
  if (id === '' || isBuiltInThemeId(id)) {
    throw new Error(m.theme_file_error_reserved({ name: label }));
  }
  const css = parseCss(value['css']);
  return { id, label, colors: parseColors(value), ...(css === undef ? {} : { css }) };
};

const JSON_INDENT = 2;

export const serializeThemeFile = (theme: ThemeDefinition): string =>
  `${JSON.stringify(
    {
      version: THEME_FILE_VERSION,
      name: theme.label,
      ...theme.colors,
      ...(theme.css === undef ? {} : { css: theme.css }),
    },
    null,
    JSON_INDENT,
  )}\n`;
