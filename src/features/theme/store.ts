import { logError } from '@/lib/log';

import type { ThemeAppearance, ThemeColors } from './roles';

import { STANDARD_COLORS } from './palette';
import {
  BUILT_IN_THEMES,
  isBuiltInThemeId,
  parseThemeFile,
  STANDARD_THEME,
  STANDARD_THEME_ID,
  themeAppearances,
  THEME_FILE_VERSION,
  type ThemeDefinition,
} from './themes';

const THEMES_STORAGE_KEY = 'manafish:themes:v1';
const SELECTION_STORAGE_KEY = 'manafish:theme-selection:v1';

/** The theme used in each appearance, so light and dark can come from different themes. */
export type ThemeSelection = Record<ThemeAppearance, string>;

const [undef] = [] as undefined[];
const STANDARD_SELECTION: ThemeSelection = { light: STANDARD_THEME_ID, dark: STANDARD_THEME_ID };

const readJson = (key: string): unknown => {
  try {
    const stored = globalThis.localStorage.getItem(key);
    return stored === null ? undef : JSON.parse(stored);
  } catch (error: unknown) {
    logError('Failed to read stored themes:', error);
    return undef;
  }
};

const writeJson = (key: string, value: unknown): void => {
  globalThis.localStorage.setItem(key, JSON.stringify(value));
};

/** Stored themes use the theme file format; one bad entry does not drop the rest. */
const readStoredThemes = (): ThemeDefinition[] => {
  const stored = readJson(THEMES_STORAGE_KEY);
  if (!Array.isArray(stored)) {
    return [];
  }
  return stored.flatMap((entry: unknown) => {
    try {
      return [parseThemeFile(entry)];
    } catch {
      return [];
    }
  });
};

const toStoredTheme = (theme: ThemeDefinition): Record<string, unknown> => ({
  version: THEME_FILE_VERSION,
  name: theme.label,
  ...theme.colors,
  ...(theme.css === undef ? {} : { css: theme.css }),
});

const [customThemes, setCustomThemes] = createSignal<ThemeDefinition[]>(readStoredThemes());

export const getTheme = (id: string): ThemeDefinition | undefined =>
  BUILT_IN_THEMES.find((theme) => theme.id === id) ??
  customThemes().find((theme) => theme.id === id);

const readStoredSelection = (): ThemeSelection => {
  const stored = readJson(SELECTION_STORAGE_KEY);
  if (typeof stored !== 'object' || stored === null) {
    return STANDARD_SELECTION;
  }
  const { light, dark } = stored as Partial<Record<ThemeAppearance, unknown>>;
  return {
    light: typeof light === 'string' ? light : STANDARD_THEME_ID,
    dark: typeof dark === 'string' ? dark : STANDARD_THEME_ID,
  };
};

const [storedSelection, setStoredSelection] = createSignal<ThemeSelection>(readStoredSelection());

const hasAppearance = (id: string, appearance: ThemeAppearance): boolean => {
  const theme = getTheme(id);
  return theme !== undef && theme.colors[appearance] !== undef;
};

/** The selection with any missing theme, or theme without that appearance, back on standard. */
export const themeSelection = (): ThemeSelection => {
  const selection = storedSelection();
  return {
    light: hasAppearance(selection.light, 'light') ? selection.light : STANDARD_THEME_ID,
    dark: hasAppearance(selection.dark, 'dark') ? selection.dark : STANDARD_THEME_ID,
  };
};

const saveSelection = (selection: ThemeSelection): void => {
  setStoredSelection(selection);
  writeJson(SELECTION_STORAGE_KEY, selection);
};

export const selectThemeFor = (appearance: ThemeAppearance, id: string): void => {
  if (hasAppearance(id, appearance)) {
    saveSelection({ ...themeSelection(), [appearance]: id });
  }
};

/** Uses a theme wherever it has colours; an appearance it lacks keeps its current theme. */
export const selectTheme = (id: string): void => {
  const theme = getTheme(id);
  if (theme === undef) {
    return;
  }
  const selection = { ...themeSelection() };
  for (const appearance of themeAppearances(theme)) {
    selection[appearance] = id;
  }
  saveSelection(selection);
};

export const activeTheme = (appearance: ThemeAppearance): ThemeDefinition =>
  getTheme(themeSelection()[appearance]) ?? STANDARD_THEME;

/** The colours in use for an appearance. */
export const activeColors = (appearance: ThemeAppearance): ThemeColors =>
  activeTheme(appearance).colors[appearance] ?? STANDARD_COLORS[appearance];

const saveThemes = (themes: ThemeDefinition[]): void => {
  writeJson(
    THEMES_STORAGE_KEY,
    themes.map((theme) => toStoredTheme(theme)),
  );
  setCustomThemes(themes);
};

/** Adds a theme, or replaces the custom theme with the same id. */
export const saveCustomTheme = (theme: ThemeDefinition): void => {
  if (isBuiltInThemeId(theme.id)) {
    throw new Error(`Theme id "${theme.id}" is reserved`);
  }
  saveThemes([...customThemes().filter((existing) => existing.id !== theme.id), theme]);
};

/** Removes a custom theme; an appearance that used it falls back to standard. */
export const removeCustomTheme = (id: string): void => {
  saveThemes(customThemes().filter((theme) => theme.id !== id));
};

export { customThemes };
