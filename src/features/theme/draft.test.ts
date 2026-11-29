// @vitest-environment happy-dom
import { createRoot } from 'solid-js';
import { beforeEach, expect, it, vi } from 'vitest';

import type { ThemeEditorSession } from './editorSession';

import { createThemeDraft, type ThemeDraft } from './draft';
import { deriveThemeColors, STANDARD_COLORS } from './palette';
import { THEME_FAMILY_GROUPS } from './roles';
import {
  activeColors,
  customThemes,
  getTheme,
  removeCustomTheme,
  selectTheme,
  selectThemeFor,
  themeSelection,
} from './store';
import {
  BUILT_IN_THEMES,
  STANDARD_THEME,
  THEME_NAME_MAX_LENGTH,
  type ThemeDefinition,
} from './themes';

vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

const draftFor = (session: Partial<ThemeEditorSession> = {}): ThemeDraft =>
  createRoot(() =>
    createThemeDraft({
      key: 1,
      seed: STANDARD_THEME,
      editing: false,
      name: '',
      appearance: 'dark',
      ...session,
    }),
  );

const saved = (draft: ThemeDraft): ThemeDefinition => {
  const theme = draft.save();
  if (!theme) {
    throw new Error(`Theme was not saved: ${draft.error()}`);
  }
  return theme;
};

beforeEach(() => {
  for (const theme of customThemes()) {
    removeCustomTheme(theme.id);
  }
  selectTheme(STANDARD_THEME.id);
});

it('creates a theme from two colours and makes it active', () => {
  const draft = draftFor();
  draft.setName('Night Dive');
  draft.setSeed('background', '#101b24');
  draft.setSeed('primary', '#6cb8e6');

  const theme = saved(draft);

  expect(theme.id).toBe('night-dive');
  expect(theme.colors.dark).toEqual(deriveThemeColors('#101b24', '#6cb8e6'));
  // The untouched light palette is the seed theme's.
  expect(theme.colors.light).toEqual(STANDARD_COLORS.light);
  expect(themeSelection()).toEqual({ light: 'night-dive', dark: 'night-dive' });
  expect(activeColors('dark').background).toBe('#101b24');
});

it('stores a saved theme so it is there after a restart', () => {
  saved(draftFor({ name: 'Kept' }));

  expect(JSON.parse(localStorage.getItem('manafish:themes:v1') ?? '[]')).toHaveLength(1);
});

it('edits one family in advanced mode without touching the rest', () => {
  const draft = draftFor({ name: 'Rings' });
  const focus = THEME_FAMILY_GROUPS.flatMap((group) => group.families).find(
    (family) => family.id === 'focus',
  );
  if (!focus) {
    throw new Error('Focus family missing');
  }
  draft.setAdvanced(true);
  draft.setFamily(focus, '#ff00ff');

  expect(saved(draft).colors.dark).toEqual({ ...STANDARD_COLORS.dark, ring: '#ff00ff' });
});

it('drops hand-picked colours when advanced mode is turned off', () => {
  const draft = draftFor({ name: 'Simple again' });
  draft.setAdvanced(true);
  draft.setAdvanced(false);

  expect(draft.colors()).toEqual(
    deriveThemeColors(STANDARD_COLORS.dark.background, STANDARD_COLORS.dark.primary),
  );
});

it.each([
  ['no name', '   '],
  ['a name without letters or digits', '!!!'],
  ['a built-in name', 'Grove'],
  ['a name that is too long', 'x'.repeat(THEME_NAME_MAX_LENGTH + 1)],
])('refuses to save with %s', (_reason, name) => {
  const draft = draftFor();
  draft.setName(name);

  expect(draft.save()).toBeUndefined();
  expect(draft.error()).toBeTruthy();
  expect(customThemes()).toHaveLength(0);
});

it('refuses a name another custom theme already has, and CSS that loads files', () => {
  const first = draftFor({ name: 'Taken' });
  saved(first);

  const second = draftFor({ name: 'taken' });
  expect(second.save()).toBeUndefined();

  const loader = draftFor({ name: 'Loader' });
  loader.setCss('@import url("https://example.com/x.css");');
  expect(loader.save()).toBeUndefined();
  expect(customThemes().map((theme) => theme.id)).toEqual(['taken']);
});

it('renames a theme in place and keeps it selected where it was in use', () => {
  const original = saved(draftFor({ name: 'Old name' }));
  selectThemeFor('light', 'grove');

  const draft = draftFor({ seed: original, editing: true, name: original.label });
  draft.setName('New name');
  saved(draft);

  expect(customThemes().map((theme) => theme.id)).toEqual(['new-name']);
  expect(themeSelection()).toEqual({ light: 'grove', dark: 'new-name' });
});

it('falls back to the standard theme when the theme in use is removed', () => {
  saved(draftFor({ name: 'Short lived' }));
  removeCustomTheme('short-lived');

  expect(themeSelection()).toEqual({ light: 'manafish', dark: 'manafish' });
  expect(getTheme('short-lived')).toBeUndefined();
});

it('uses a single-appearance theme only for the appearance it has', () => {
  const [, grove] = BUILT_IN_THEMES;
  if (!grove) {
    throw new Error('Preset missing');
  }
  const darkOnly: ThemeDefinition = {
    id: 'x',
    label: 'X',
    colors: grove.colors.dark ? { dark: grove.colors.dark } : {},
  };
  const draft = draftFor({ seed: darkOnly, name: 'Dark only' });

  expect(saved(draft).colors.light).toBeUndefined();
  expect(themeSelection()).toEqual({ light: 'manafish', dark: 'dark-only' });
});
