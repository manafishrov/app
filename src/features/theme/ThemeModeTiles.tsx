import type { Component } from 'solid-js';

import { cn, Theme, useTheme } from '@manafishrov/ui';

import * as m from '@/paraglide/messages';

import { activeColors } from './store';
import { ThemeWireframe } from './ThemeWireframe';

type ModeOption = { mode: Theme; title: () => string; label: () => string };

const MODES: ModeOption[] = [
  {
    mode: Theme.system,
    title: () => m.theme_mode_system(),
    label: () => m.theme_mode_system_label(),
  },
  {
    mode: Theme.light,
    title: () => m.theme_mode_light(),
    label: () => m.theme_mode_light_label(),
  },
  {
    mode: Theme.dark,
    title: () => m.theme_mode_dark(),
    label: () => m.theme_mode_dark_label(),
  },
];

const ModeWireframe: Component<{ mode: Theme }> = (props) => (
  <Show
    when={props.mode === Theme.system}
    fallback={
      <ThemeWireframe
        panes={[{ colors: activeColors(props.mode === Theme.dark ? 'dark' : 'light') }]}
      />
    }
  >
    <ThemeWireframe
      panes={[
        { colors: activeColors('light'), clip: 'left' },
        { colors: activeColors('dark'), clip: 'right' },
      ]}
    />
  </Show>
);

/** System, light or dark, each drawn in the theme it would use. */
export const ThemeModeTiles: Component = () => {
  const { theme, setTheme } = useTheme();
  return (
    <div role='group' aria-label={m.theme_mode_group_label()} class='grid grid-cols-3 gap-3'>
      <For each={MODES}>
        {(option) => (
          <button
            type='button'
            aria-label={option.label()}
            aria-pressed={theme() === option.mode}
            class={cn(
              'flex cursor-pointer flex-col gap-1.5 rounded-xl border p-2 text-xs font-medium transition-colors outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-foreground/60',
              theme() === option.mode
                ? 'border-transparent bg-accent/50 text-foreground ring-2 ring-ring ring-inset'
                : 'border-border bg-card text-muted-foreground hover:bg-muted',
            )}
            onClick={() => {
              setTheme(option.mode);
            }}
          >
            <ModeWireframe mode={option.mode} />
            <span>{option.title()}</span>
          </button>
        )}
      </For>
    </div>
  );
};
