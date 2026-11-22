import type { Component, JSXElement } from 'solid-js';

import { cn } from '@manafishrov/ui';
import { Button } from '@manafishrov/ui/button';
import DarkModeIcon from '~icons/material-symbols/dark-mode-outline';
import LightModeIcon from '~icons/material-symbols/light-mode-outline';

import * as m from '@/paraglide/messages';

import type { ThemeAppearance, ThemeColors } from './roles';

import { themeAppearances, type ThemeDefinition } from './themes';
import { ThemeSwatch } from './ThemeSwatch';

export type ThemeCardAction = { label: string; Icon: Component; run: () => void };

type ThemeCardProps = {
  theme: ThemeDefinition;
  /** Appearances this theme is currently used for. */
  activeFor: ThemeAppearance[];
  onUse: () => void;
  onUseFor: (appearance: ThemeAppearance) => void;
  actions: ThemeCardAction[];
};

const useForLabel = (theme: ThemeDefinition, appearance: ThemeAppearance): string =>
  appearance === 'light'
    ? m.theme_use_for_light({ name: theme.label })
    : m.theme_use_for_dark({ name: theme.label });

const AppearanceBadge: Component<{ appearance: ThemeAppearance }> = (props) => (
  <span class='pointer-events-none absolute right-0.5 bottom-0.5 flex size-5 items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm'>
    <Show when={props.appearance === 'light'} fallback={<DarkModeIcon class='size-3' />}>
      <LightModeIcon class='size-3' />
    </Show>
  </span>
);

type SwatchButtonProps = ThemeCardProps & { appearance: ThemeAppearance; colors: ThemeColors };

/** The ring marks the appearance this theme is used for; the badge says which one it is. */
const SwatchButton: Component<SwatchButtonProps> = (props) => {
  const picked = (): boolean => props.activeFor.includes(props.appearance);
  return (
    <button
      type='button'
      title={useForLabel(props.theme, props.appearance)}
      aria-label={useForLabel(props.theme, props.appearance)}
      aria-pressed={picked()}
      class={cn(
        'relative flex size-[68px] shrink-0 cursor-pointer items-center justify-center rounded-full p-1.5 transition-transform outline-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-foreground/60',
        !picked() && 'hover:scale-105',
      )}
      onClick={(event) => {
        event.stopPropagation();
        props.onUseFor(props.appearance);
      }}
    >
      <ThemeSwatch colors={props.colors} appearance={props.appearance} />
      <Show when={picked()}>
        <span
          aria-hidden='true'
          class='pointer-events-none absolute inset-0 rounded-full shadow-[inset_0_0_0_2px_var(--ring)]'
        />
        <AppearanceBadge appearance={props.appearance} />
      </Show>
    </button>
  );
};

/** One swatch per appearance; clicking it uses the theme for that appearance only. */
const AppearanceSwatches: Component<ThemeCardProps> = (props) => (
  <div class='flex min-h-16 items-center justify-center gap-2.5 px-3 pt-3'>
    <For each={themeAppearances(props.theme)}>
      {(appearance) => (
        <Show when={props.theme.colors[appearance]}>
          {(colors) => <SwatchButton {...props} appearance={appearance} colors={colors()} />}
        </Show>
      )}
    </For>
  </div>
);

const CardActions: Component<{ actions: ThemeCardAction[] }> = (props) => (
  <div class='flex shrink-0 items-center'>
    <For each={props.actions}>
      {(action): JSXElement => (
        <Button
          variant='ghost'
          size='icon-xs'
          title={action.label}
          aria-label={action.label}
          onClick={(event: MouseEvent) => {
            event.stopPropagation();
            action.run();
          }}
        >
          <action.Icon />
        </Button>
      )}
    </For>
  </div>
);

/** A theme in the library. Clicking the card uses it for every appearance it has. */
export const ThemeCard: Component<ThemeCardProps> = (props) => (
  // The name button below does the same for keyboard and screen reader users.
  // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
  <div
    data-theme-card={props.theme.id}
    class='cursor-pointer overflow-hidden rounded-xl border border-border bg-card transition-colors hover:bg-muted'
    onClick={props.onUse}
  >
    <AppearanceSwatches {...props} />
    <div class='flex items-center gap-1 px-3 pt-2 pb-3'>
      <button
        type='button'
        class='min-w-0 flex-1 cursor-pointer truncate text-left text-sm font-medium'
        aria-label={m.theme_use({ name: props.theme.label })}
        aria-pressed={props.activeFor.length > 0}
        onClick={(event) => {
          event.stopPropagation();
          props.onUse();
        }}
      >
        {props.theme.label}
      </button>
      <CardActions actions={props.actions} />
    </div>
  </div>
);
