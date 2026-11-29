import type { Component, JSX } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import { toast } from '@manafishrov/ui/toaster';
import { Portal } from 'solid-js/web';
import BrushIcon from '~icons/material-symbols/brush-outline';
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
  <div class='flex items-center justify-end gap-2 border-t border-border/70 px-3 py-2'>
    <Button variant='ghost' size='sm' onClick={closeThemeEditor}>
      {m.theme_editor_cancel()}
    </Button>
    <Button
      size='sm'
      disabled={props.draft.name().trim() === ''}
      onClick={() => {
        saveDraft(props.draft);
      }}
    >
      <Show when={!props.editing}>
        <BrushIcon />
      </Show>
      {props.editing ? m.theme_editor_save() : m.theme_create()}
    </Button>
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
    class='flex cursor-grab touch-none items-center gap-1 border-b border-border/70 px-3 py-2 select-none active:cursor-grabbing'
    onPointerDown={props.drag.onPointerDown}
    onPointerMove={props.drag.onPointerMove}
    onPointerUp={props.drag.onPointerUp}
    onPointerCancel={props.drag.onPointerUp}
  >
    <div class='flex min-w-0 flex-1 items-baseline gap-2'>
      <h2 class='shrink-0 text-sm font-medium'>{props.title}</h2>
      <Show when={!props.minimized}>
        <p class='truncate text-xs text-muted-foreground'>{m.theme_editor_hint()}</p>
      </Show>
    </div>
    <div class='flex items-center'>
      <Button
        variant='ghost'
        size='icon-xs'
        aria-label={props.minimized ? m.theme_editor_expand() : m.theme_editor_minimize()}
        title={props.minimized ? m.theme_editor_expand() : m.theme_editor_minimize()}
        onClick={props.onToggleMinimized}
      >
        <Show when={props.minimized} fallback={<ExpandIcon />}>
          <CollapseIcon />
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
    : { right: '1rem', bottom: '1rem' };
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
        class='theme-editor-panel fixed z-[95] flex max-h-[min(42rem,calc(100dvh-4rem))] w-[min(26rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border text-popover-foreground'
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
