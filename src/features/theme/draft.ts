import type { Accessor } from 'solid-js';

import { createStore } from 'solid-js/store';

import * as m from '@/paraglide/messages';

import type { ThemeEditorSession } from './editorSession';
import type { ThemeAppearance, ThemeColors, ThemeFamily } from './roles';

import {
  applyFamilyColor,
  isDerivedPalette,
  rederiveThemeColors,
  STANDARD_COLORS,
} from './palette';
import {
  customThemes,
  removeCustomTheme,
  saveCustomTheme,
  selectTheme,
  selectThemeFor,
  themeSelection,
} from './store';
import {
  APPEARANCES,
  isBuiltInThemeId,
  isSafeThemeCss,
  themeAppearances,
  themeIdFromName,
  THEME_NAME_MAX_LENGTH,
  type ThemeDefinition,
} from './themes';

const [undef] = [] as undefined[];

type DraftInput = {
  name: string;
  css: string;
  palettes: Record<ThemeAppearance, ThemeColors>;
  /** Appearances the saved theme carries: those it had, plus any that were edited. */
  included: readonly ThemeAppearance[];
  /** Id of the theme being changed in place, if any. */
  editingId: string | undefined;
  existingIds: readonly string[];
};

type DraftResult = { theme: ThemeDefinition } | { error: string };

const nameError = (input: DraftInput, id: string): string | undefined => {
  const name = input.name.trim();
  if (id === '') {
    return m.theme_editor_error_name();
  }
  if (name.length > THEME_NAME_MAX_LENGTH) {
    return m.theme_editor_error_name_length({ max: THEME_NAME_MAX_LENGTH });
  }
  if (isBuiltInThemeId(id)) {
    return m.theme_editor_error_reserved({ name });
  }
  if (id !== input.editingId && input.existingIds.includes(id)) {
    return m.theme_editor_error_exists({ name });
  }
  return undef;
};

const includedPalettes = (input: DraftInput): ThemeDefinition['colors'] => {
  const colors: ThemeDefinition['colors'] = {};
  for (const appearance of input.included) {
    colors[appearance] = input.palettes[appearance];
  }
  return colors;
};

/** Validates a draft and turns it into the theme that would be saved. */
export const draftToTheme = (input: DraftInput): DraftResult => {
  const id = themeIdFromName(input.name);
  const error = nameError(input, id);
  if (error !== undef) {
    return { error };
  }
  if (!isSafeThemeCss(input.css)) {
    return { error: m.theme_editor_error_css() };
  }
  const css = input.css.trim();
  return {
    theme: {
      id,
      label: input.name.trim(),
      colors: includedPalettes(input),
      ...(css === '' ? {} : { css }),
    },
  };
};

/** Saves the theme. A new theme becomes active; a renamed one keeps its place in the selection. */
export const commitTheme = (theme: ThemeDefinition, editingId: string | undefined): void => {
  const previous = themeSelection();
  saveCustomTheme(theme);
  if (editingId === undef) {
    selectTheme(theme.id);
    return;
  }
  if (editingId !== theme.id) {
    removeCustomTheme(editingId);
    for (const appearance of APPEARANCES) {
      if (previous[appearance] === editingId) {
        selectThemeFor(appearance, theme.id);
      }
    }
  }
};

export type ThemeDraft = {
  name: Accessor<string>;
  setName: (name: string) => void;
  css: Accessor<string>;
  setCss: (css: string) => void;
  appearance: Accessor<ThemeAppearance>;
  setAppearance: (appearance: ThemeAppearance) => void;
  advanced: Accessor<boolean>;
  setAdvanced: (advanced: boolean) => void;
  colors: Accessor<ThemeColors>;
  /** Simple mode: derives the whole palette again from the two seed colours. */
  setSeed: (seed: 'background' | 'primary', value: string) => void;
  setFamily: (family: ThemeFamily, value: string) => void;
  error: Accessor<string | undefined>;
  /** Saves and returns the theme, or sets `error` and returns undefined. */
  save: () => ThemeDefinition | undefined;
};

type DraftState = {
  palettes: Record<ThemeAppearance, ThemeColors>;
  touched: Record<ThemeAppearance, boolean>;
};

const initialState = (seed: ThemeDefinition): DraftState => ({
  palettes: {
    light: seed.colors.light ?? STANDARD_COLORS.light,
    dark: seed.colors.dark ?? STANDARD_COLORS.dark,
  },
  touched: { light: false, dark: false },
});

type PaletteEditor = Pick<
  ThemeDraft,
  'colors' | 'advanced' | 'setAdvanced' | 'setSeed' | 'setFamily'
> & {
  palettes: () => Record<ThemeAppearance, ThemeColors>;
  included: () => ThemeAppearance[];
};

/** The two palettes and the edits made to whichever one is showing. */
const createPaletteEditor = (
  session: ThemeEditorSession,
  appearance: Accessor<ThemeAppearance>,
  clearError: () => void,
): PaletteEditor => {
  const [state, setState] = createStore<DraftState>(initialState(session.seed));
  const colors = (): ThemeColors => state.palettes[appearance()];
  // A saved theme with hand-picked colours opens on them; anything new starts simple.
  const [advanced, setAdvancedValue] = createSignal(session.editing && !isDerivedPalette(colors()));
  const setColors = (next: ThemeColors): void => {
    setState('palettes', appearance(), next);
    setState('touched', appearance(), true);
    clearError();
  };
  const rederive = (background: string, primary: string): void => {
    setColors(rederiveThemeColors(colors(), background, primary));
  };
  return {
    colors,
    advanced,
    setAdvanced: (next) => {
      setAdvancedValue(next);
      if (!next) {
        // Simple mode means two colours and nothing else, so drop the hand-picked ones.
        rederive(colors().background, colors().primary);
      }
    },
    setSeed: (seed, value) => {
      rederive(
        seed === 'background' ? value : colors().background,
        seed === 'primary' ? value : colors().primary,
      );
    },
    setFamily: (family, value) => {
      setColors(applyFamilyColor(colors(), family, value));
    },
    palettes: () => state.palettes,
    included: () =>
      APPEARANCES.filter(
        (candidate) =>
          state.touched[candidate] || themeAppearances(session.seed).includes(candidate),
      ),
  };
};

/** A text signal whose setter also clears the draft's error. */
const createTextField = (
  initial: string,
  clearError: () => void,
): [Accessor<string>, (next: string) => void] => {
  const [value, setValue] = createSignal(initial);
  return [
    value,
    (next): void => {
      setValue(next);
      clearError();
    },
  ];
};

/** The editable copy of a theme behind the editor panel. */
export const createThemeDraft = (session: ThemeEditorSession): ThemeDraft => {
  const [error, setError] = createSignal<string>();
  const clearError = (): void => {
    setError(undef);
  };
  const [name, setName] = createTextField(session.name, clearError);
  const [css, setCss] = createTextField(session.seed.css ?? '', clearError);
  const [appearance, setAppearance] = createSignal(session.appearance);
  const { palettes, included, ...palette } = createPaletteEditor(session, appearance, clearError);
  const editingId = session.editing ? session.seed.id : undef;
  const save = (): ThemeDefinition | undefined => {
    const result = draftToTheme({
      name: name(),
      css: css(),
      palettes: palettes(),
      included: included(),
      editingId,
      existingIds: customThemes().map((theme) => theme.id),
    });
    if ('error' in result) {
      setError(result.error);
      return undef;
    }
    commitTheme(result.theme, editingId);
    return result.theme;
  };
  return { name, setName, css, setCss, appearance, setAppearance, ...palette, error, save };
};
