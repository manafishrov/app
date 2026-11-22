import type { Component } from 'solid-js';

import { useAppliedTheme } from './apply';
import { themeEditorSession } from './editorSession';
import { ThemeEditorPanel } from './ThemeEditorPanel';

/**
 * Applies the selected theme and hosts the editor above every route, so it
 * stays open while the user moves between settings and the cockpit.
 */
export const ThemeRuntime: Component = () => {
  useAppliedTheme();
  return (
    <Show when={themeEditorSession()} keyed>
      {(session) => <ThemeEditorPanel session={session} />}
    </Show>
  );
};
