import type { Component, JSXElement } from 'solid-js';

import { cn } from '@manafishrov/ui';
import { Button } from '@manafishrov/ui/button';
import DarkModeIcon from '~icons/material-symbols/dark-mode-outline';
import LightModeIcon from '~icons/material-symbols/light-mode-outline';

import * as m from '@/paraglide/messages';

import type { ThemeAppearance } from './roles';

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
  <span class='absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full border border-border bg-background text-foreground'>
    <Show when={props.appearance === 'light'} fallback={<DarkModeIcon class='size-2.5' />}>
      <LightModeIcon class='size-2.5' />
    </Show>
  </span>
);

/** One swatch per appearance; clicking it uses the theme for that appearance only. */
const AppearanceSwatches: Component<ThemeCardProps> = (props) => (
  <div class='flex h-16 items-center justify-center gap-3'>
    <For each={themeAppearances(props.theme)}>
      {(appearance) => {
        const colors = (): ThemeDefinition['colors'][ThemeAppearance] =>
          props.theme.colors[appearance];
        return (
          <Show when={colors()}>
            {(present) => (
              <button
                type='button'
                title={useForLabel(props.theme, appearance)}
                aria-label={useForLabel(props.theme, appearance)}
                aria-pressed={props.activeFor.includes(appearance)}
                class={cn(
                  'relative cursor-pointer rounded-full',
                  props.activeFor.includes(appearance) &&
                    'ring-2 ring-ring ring-offset-2 ring-offset-card',
                )}
                onClick={(event) => {
                  event.stopPropagation();
                  props.onUseFor(appearance);
                }}
              >
                <ThemeSwatch colors={present()} />
                <Show when={props.activeFor.includes(appearance)}>
                  <AppearanceBadge appearance={appearance} />
                </Show>
              </button>
            )}
          </Show>
        );
      }}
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
    class={cn(
      'cursor-pointer rounded-lg border bg-card transition-colors hover:bg-muted',
      props.activeFor.length > 0 ? 'border-ring' : 'border-border',
    )}
    onClick={props.onUse}
  >
    <AppearanceSwatches {...props} />
    <div class='flex items-center gap-1 px-3 pb-2'>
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
