import { toast } from '@manafishrov/ui/toaster';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { openTextFile, saveTextFile } from '@/tauri/files';

import type { ThemeAppearance } from './roles';

import { openThemeEditor } from './editorSession';
import { activeTheme, getTheme, saveCustomTheme, selectTheme } from './store';
import { parseThemeFile, serializeThemeFile, type ThemeDefinition } from './themes';

const [undef] = [] as undefined[];
const JSON_EXTENSION = 'json';

/** A theme opens on the palette it has when it lacks the one in use. */
const editableAppearance = (
  theme: ThemeDefinition,
  appearance: ThemeAppearance,
): ThemeAppearance => {
  if (theme.colors[appearance] !== undef) {
    return appearance;
  }
  return appearance === 'light' ? 'dark' : 'light';
};

/** Opens the editor on a new theme that starts from the one in use. */
export const createTheme = (appearance: ThemeAppearance): void => {
  openThemeEditor({ seed: activeTheme(appearance), editing: false, name: '', appearance });
};

export const duplicateTheme = (theme: ThemeDefinition, appearance: ThemeAppearance): void => {
  openThemeEditor({
    seed: theme,
    editing: false,
    name: m.theme_copy_name({ name: theme.label }),
    appearance: editableAppearance(theme, appearance),
  });
};

export const editTheme = (theme: ThemeDefinition, appearance: ThemeAppearance): void => {
  openThemeEditor({
    seed: theme,
    editing: true,
    name: theme.label,
    appearance: editableAppearance(theme, appearance),
  });
};

const parseContents = (contents: string): ThemeDefinition => {
  let parsed: unknown = undef;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new Error(m.theme_file_error_json());
  }
  return parseThemeFile(parsed);
};

const installImported = (contents: string): void => {
  const theme = parseContents(contents);
  const replaced = getTheme(theme.id) !== undef;
  saveCustomTheme(theme);
  selectTheme(theme.id);
  toast.create({
    title: replaced
      ? m.theme_toast_updated({ name: theme.label })
      : m.theme_toast_added({ name: theme.label }),
    type: 'success',
  });
};

/** Picks a theme file, installs it and makes it active. Problems are shown as a toast. */
export const importTheme = (): void => {
  openTextFile(JSON_EXTENSION, m.theme_import_dialog_title())
    .then((contents) => {
      if (contents !== null) {
        installImported(contents);
      }
    })
    .catch((error: unknown) => {
      logError('Failed to import theme:', error);
      toast.create({
        title: m.theme_toast_import_failed(),
        description: error instanceof Error ? error.message : String(error),
        type: 'error',
      });
    });
};

export const exportTheme = (theme: ThemeDefinition): void => {
  saveTextFile(serializeThemeFile(theme), `${theme.id}.json`, m.theme_export_dialog_title())
    .then((saved) => {
      if (saved) {
        toast.create({ title: m.theme_toast_exported(), type: 'success' });
      }
    })
    .catch((error: unknown) => {
      logError('Failed to export theme:', error);
      toast.create({ title: m.theme_toast_export_failed(), type: 'error' });
    });
};
