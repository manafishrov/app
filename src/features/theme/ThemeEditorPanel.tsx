import type { Component, JSX } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import { toast } from '@manafishrov/ui/toaster';
import { Portal } from 'solid-js/web';
import CloseIcon from '~icons/material-symbols/close';
import ExpandIcon from '~icons/material-symbols/keyboard-arrow-down';
import CollapseIcon from '~icons/material-symbols/keyboard-arrow-up';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';

import { setThemePreview } from './apply';
import { createThemeDraft, type ThemeDraft } from './draft';
import { closeThemeEditor, type ThemeEditorSession } from './editorSession';
import { createPanelDrag, type PanelDrag } from './panelDrag';
import { ThemeEditorBody } from './ThemeEditorSections';
import { isSafeThemeCss } from './themes';

const [undef] = [] as undefined[];

/** Shows the draft across the whole app for as long as the editor is open. */
const usePreview = (draft: ThemeDraft): void => {
  createEffect(() => {
    setThemePreview({
      appearance: draft.appearance(),
      colors: draft.colors(),
      // Unsafe CSS is never applied, not even as a preview.
      css: isSafeThemeCss(draft.css()) ? draft.css() : '',
    });
  });
  onCleanup(() => {
    setThemePreview(undef);
  });
};

const saveDraft = (draft: ThemeDraft): void => {
  try {
    if (draft.save()) {
      closeThemeEditor();
    }
  } catch (error: unknown) {
    // Browser storage can be full or unavailable.
    logError('Failed to save theme:', error);
    toast.create({ title: m.theme_toast_save_failed(), type: 'error' });
  }
};

const EditorFooter: Component<{ draft: ThemeDraft; editing: boolean }> = (props) => (
  <div class='flex flex-col gap-2 border-t border-border p-3'>
    <Show when={props.draft.error()}>
      {(error) => (
        <p role='alert' class='text-xs text-destructive'>
          {error()}
        </p>
      )}
    </Show>
    <div class='flex justify-end gap-2'>
      <Button variant='outline' size='sm' onClick={closeThemeEditor}>
        {m.theme_editor_cancel()}
      </Button>
      <Button
        size='sm'
        onClick={() => {
          saveDraft(props.draft);
        }}
      >
        {props.editing ? m.theme_editor_save() : m.theme_create()}
      </Button>
    </div>
  </div>
);

type HeaderProps = {
  title: string;
  drag: PanelDrag;
  minimized: boolean;
  onToggleMinimized: () => void;
};

const EditorHeader: Component<HeaderProps> = (props) => (
  <div
    class='flex cursor-grab touch-none items-center justify-between gap-2 border-b border-border py-1.5 pr-1.5 pl-3 select-none active:cursor-grabbing'
    onPointerDown={props.drag.onPointerDown}
    onPointerMove={props.drag.onPointerMove}
    onPointerUp={props.drag.onPointerUp}
    onPointerCancel={props.drag.onPointerUp}
  >
    <h2 class='text-sm font-semibold'>{props.title}</h2>
    <div class='flex items-center'>
      <Button
        variant='ghost'
        size='icon-xs'
        aria-label={props.minimized ? m.theme_editor_expand() : m.theme_editor_minimize()}
        title={props.minimized ? m.theme_editor_expand() : m.theme_editor_minimize()}
        onClick={props.onToggleMinimized}
      >
        <Show when={props.minimized} fallback={<CollapseIcon />}>
          <ExpandIcon />
        </Show>
      </Button>
      <Button
        variant='ghost'
        size='icon-xs'
        aria-label={m.theme_editor_close()}
        title={m.theme_editor_close()}
        onClick={closeThemeEditor}
      >
        <CloseIcon />
      </Button>
    </div>
  </div>
);

const panelStyle = (drag: PanelDrag): JSX.CSSProperties => {
  const position = drag.position();
  return position
    ? { left: `${position.left}px`, top: `${position.top}px` }
    : { right: '1rem', top: '2.75rem' };
};

/**
 * The theme editor: a panel that floats over the app so every change can be
 * seen on the real screens, including the cockpit, before it is saved.
 */
export const ThemeEditorPanel: Component<{ session: ThemeEditorSession }> = (props) => {
  const draft = createThemeDraft(props.session);
  const [panel, setPanel] = createSignal<HTMLElement>();
  const [minimized, setMinimized] = createSignal(false);
  const drag = createPanelDrag(panel);
  const title = (): string =>
    props.session.editing ? m.theme_editor_edit_title() : m.theme_editor_create_title();
  usePreview(draft);
  return (
    <Portal>
      <section
        ref={setPanel}
        aria-label={title()}
        data-theme-editor
        class='fixed z-[95] flex max-h-[calc(100dvh-3.5rem)] w-[22rem] max-w-[calc(100vw-1rem)] flex-col rounded-lg border border-border bg-popover text-popover-foreground shadow-dialog'
        style={panelStyle(drag)}
      >
        <EditorHeader
          title={title()}
          drag={drag}
          minimized={minimized()}
          onToggleMinimized={() => {
            setMinimized((current) => !current);
          }}
        />
        <Show when={!minimized()}>
          <ThemeEditorBody draft={draft} />
          <EditorFooter draft={draft} editing={props.session.editing} />
        </Show>
      </section>
    </Portal>
  );
};
