import type { Component } from 'solid-js';

import { cn, Theme, useTheme } from '@manafishrov/ui';
import CheckIcon from '~icons/material-symbols/check-circle';
import ComputerIcon from '~icons/material-symbols/computer-outline';
import DarkIcon from '~icons/material-symbols/dark-mode-outline';
import LightIcon from '~icons/material-symbols/light-mode-outline';
import PhoneIcon from '~icons/material-symbols/smartphone-outline';

import { isMobile } from '@/lib/platform';
import * as m from '@/paraglide/messages';

import { activeColors } from './store';
import { ThemeWireframe } from './ThemeWireframe';

type ModeOption = {
  mode: Theme;
  Icon: Component<{ class?: string }>;
  title: () => string;
  label: () => string;
};

const MODES: ModeOption[] = [
  {
    mode: Theme.system,
    Icon: isMobile ? PhoneIcon : ComputerIcon,
    title: () => m.theme_mode_system(),
    label: () => m.theme_mode_system_label(),
  },
  {
    mode: Theme.light,
    Icon: LightIcon,
    title: () => m.theme_mode_light(),
    label: () => m.theme_mode_light_label(),
  },
  {
    mode: Theme.dark,
    Icon: DarkIcon,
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
              'group flex cursor-pointer flex-col gap-2 rounded-xl border p-2 text-left transition-colors outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-foreground/60',
              theme() === option.mode
                ? 'border-transparent bg-accent/50 ring-2 ring-ring ring-inset'
                : 'border-border bg-card hover:bg-muted',
            )}
            onClick={() => {
              setTheme(option.mode);
            }}
          >
            <ModeWireframe mode={option.mode} />
            <span
              class={cn(
                'flex items-center gap-1.5 px-1 pb-0.5 text-sm font-medium',
                theme() === option.mode ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              <option.Icon class='size-4' />
              <span class='flex-1'>{option.title()}</span>
              <Show when={theme() === option.mode}>
                <CheckIcon class='size-4 text-primary' />
              </Show>
            </span>
          </button>
        )}
      </For>
    </div>
  );
};
