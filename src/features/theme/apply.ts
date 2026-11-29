import { useTheme } from '@manafishrov/ui';

import { THEME_ROLES, THEME_VARIABLES, type ThemeAppearance, type ThemeColors } from './roles';
import { activeTheme } from './store';
import { STANDARD_THEME_ID } from './themes';

/** A theme being edited: shown over the saved selection until the editor closes. */
export type ThemePreview = { appearance: ThemeAppearance; colors: ThemeColors; css: string };

const [undef] = [] as undefined[];
const STYLE_ELEMENT_ID = 'manafish-theme-css';
const [themePreview, setThemePreview] = createSignal<ThemePreview>();

const applyColors = (root: HTMLElement, colors: ThemeColors | undefined): void => {
  for (const role of THEME_ROLES) {
    if (colors === undef) {
      // The standard theme is the stylesheet itself.
      root.style.removeProperty(THEME_VARIABLES[role]);
    } else {
      root.style.setProperty(THEME_VARIABLES[role], colors[role]);
    }
  }
};

const applyCss = (css: string): void => {
  let style = document.querySelector<HTMLStyleElement>(`#${STYLE_ELEMENT_ID}`);
  if (style === null) {
    style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    document.head.append(style);
  }
  style.textContent = css;
};

type AppliedTheme = { appearance: ThemeAppearance; colors: ThemeColors | undefined; css: string };

const resolveApplied = (systemAppearance: ThemeAppearance): AppliedTheme => {
  const preview = themePreview();
  if (preview !== undef) {
    return preview;
  }
  const theme = activeTheme(systemAppearance);
  return {
    appearance: systemAppearance,
    colors: theme.id === STANDARD_THEME_ID ? undef : theme.colors[systemAppearance],
    css: theme.css ?? '',
  };
};

/**
 * Keeps the document on the selected theme, or on the editor's draft while one
 * is open. Must run inside the ui library's `ThemeProvider`.
 */
export const useAppliedTheme = (): void => {
  const { resolvedTheme } = useTheme();
  createEffect(() => {
    const applied = resolveApplied(resolvedTheme());
    const root = document.documentElement;
    // A draft may be for the other appearance than the one in use.
    root.classList.toggle('dark', applied.appearance === 'dark');
    applyColors(root, applied.colors);
    applyCss(applied.css);
  });
};

export { setThemePreview, themePreview };
