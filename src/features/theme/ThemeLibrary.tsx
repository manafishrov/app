import type { Component } from 'solid-js';

import { useTheme } from '@manafishrov/ui';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPositioner,
  AlertDialogTitle,
} from '@manafishrov/ui/alert-dialog';
import { Button } from '@manafishrov/ui/button';
import { Portal } from 'solid-js/web';
import AddIcon from '~icons/material-symbols/add';
import BrushIcon from '~icons/material-symbols/brush-outline';
import CopyIcon from '~icons/material-symbols/content-copy-outline';
import DeleteIcon from '~icons/material-symbols/delete-outline';
import EditIcon from '~icons/material-symbols/edit-outline';
import UploadIcon from '~icons/material-symbols/upload';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import * as m from '@/paraglide/messages';

import type { ThemeAppearance } from './roles';

import {
  customThemes,
  removeCustomTheme,
  selectTheme,
  selectThemeFor,
  themeSelection,
} from './store';
import { createTheme, duplicateTheme, editTheme, exportTheme, importTheme } from './themeActions';
import { ThemeCard, type ThemeCardAction } from './ThemeCard';
import { ThemeModeTiles } from './ThemeModeTiles';
import { APPEARANCES, BUILT_IN_THEMES, type ThemeDefinition } from './themes';

const [undef] = [] as undefined[];

const RemoveThemeDialog: Component<{
  theme: ThemeDefinition | undefined;
  onClose: () => void;
}> = (props) => (
  <AlertDialog
    open={props.theme !== undef}
    onOpenChange={(details): void => {
      if (!details.open) {
        props.onClose();
      }
    }}
  >
    <Portal>
      <AlertDialogOverlay class='rounded-2xl' />
      <AlertDialogPositioner>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {m.theme_remove_title({ name: props.theme ? props.theme.label : '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>{m.theme_remove_description()}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={props.onClose}>{m.theme_editor_cancel()}</AlertDialogCancel>
            <AlertDialogAction
              variant='destructive'
              onClick={() => {
                if (props.theme) {
                  removeCustomTheme(props.theme.id);
                }
                props.onClose();
              }}
            >
              {m.theme_remove_confirm()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialogPositioner>
    </Portal>
  </AlertDialog>
);

const duplicateAction = (theme: ThemeDefinition, appearance: ThemeAppearance): ThemeCardAction => ({
  label: m.theme_duplicate({ name: theme.label }),
  Icon: CopyIcon,
  run: (): void => {
    duplicateTheme(theme, appearance);
  },
});

/** Built-in themes can only be duplicated; the user's own can be changed and removed. */
const customActions = (
  theme: ThemeDefinition,
  appearance: ThemeAppearance,
  remove: (theme: ThemeDefinition) => void,
): ThemeCardAction[] => [
  duplicateAction(theme, appearance),
  {
    label: m.theme_edit({ name: theme.label }),
    Icon: EditIcon,
    run: (): void => {
      editTheme(theme, appearance);
    },
  },
  {
    label: m.theme_export({ name: theme.label }),
    Icon: UploadIcon,
    run: (): void => {
      exportTheme(theme);
    },
  },
  {
    label: m.theme_remove({ name: theme.label }),
    Icon: DeleteIcon,
    run: (): void => {
      remove(theme);
    },
  },
];

const activeFor = (theme: ThemeDefinition): ThemeAppearance[] =>
  APPEARANCES.filter((appearance) => themeSelection()[appearance] === theme.id);

const LibraryCard: Component<{ theme: ThemeDefinition; actions: ThemeCardAction[] }> = (props) => (
  <ThemeCard
    theme={props.theme}
    activeFor={activeFor(props.theme)}
    actions={props.actions}
    onUse={() => {
      selectTheme(props.theme.id);
    }}
    onUseFor={(appearance) => {
      selectThemeFor(appearance, props.theme.id);
    }}
  />
);

const LibraryHeader: Component<{ appearance: ThemeAppearance }> = (props) => (
  <div class='flex flex-wrap items-center justify-between gap-3'>
    <div>
      <h2 class='text-base font-semibold'>{m.theme_library_title()}</h2>
      <p class='text-sm text-muted-foreground'>{m.theme_library_description()}</p>
    </div>
    <div class='flex flex-wrap gap-2'>
      <Button
        variant='outline'
        size='sm'
        onClick={() => {
          createTheme(props.appearance);
        }}
      >
        <BrushIcon />
        {m.theme_create()}
      </Button>
      <Button variant='outline' size='sm' onClick={importTheme}>
        <AddIcon />
        {m.theme_import()}
      </Button>
    </div>
  </div>
);

/** Appearance settings: the colour scheme, and the theme each scheme uses. */
export const ThemeLibrary: Component = () => {
  const { resolvedTheme } = useTheme();
  const [removing, setRemoving] = createSignal<ThemeDefinition>();
  return (
    <div class='flex flex-col gap-8'>
      <SettingAnchor id='appearance.colorScheme'>
        <section class='flex flex-col gap-3'>
          <h2 class='text-base font-semibold'>{m.theme_color_scheme_title()}</h2>
          <ThemeModeTiles />
        </section>
      </SettingAnchor>
      <SettingAnchor id='appearance.theme'>
        <section class='flex flex-col gap-3'>
          <LibraryHeader appearance={resolvedTheme()} />
          <div class='grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-2'>
            <For each={BUILT_IN_THEMES}>
              {(theme) => (
                <LibraryCard theme={theme} actions={[duplicateAction(theme, resolvedTheme())]} />
              )}
            </For>
            <For each={customThemes()}>
              {(theme) => (
                <LibraryCard
                  theme={theme}
                  actions={customActions(theme, resolvedTheme(), setRemoving)}
                />
              )}
            </For>
          </div>
        </section>
      </SettingAnchor>
      <RemoveThemeDialog
        theme={removing()}
        onClose={() => {
          setRemoving(undef);
        }}
      />
    </div>
  );
};
