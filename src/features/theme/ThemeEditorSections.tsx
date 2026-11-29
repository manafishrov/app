import type { Component, JSX } from 'solid-js';

import { cn } from '@manafishrov/ui';
import { Switch, SwitchControl, SwitchThumb } from '@manafishrov/ui/switch';
import ChevronIcon from '~icons/material-symbols/chevron-right';

import * as m from '@/paraglide/messages';

import type { ThemeDraft } from './draft';

import { THEME_FAMILY_GROUPS, type ThemeAppearance, type ThemeFamilyGroup } from './roles';
import { ThemeColorField } from './ThemeColorField';
import { APPEARANCES } from './themes';

const CSS_ROWS = 4;

const INPUT_CLASS =
  'h-8 w-full min-w-0 rounded-lg border border-border bg-background px-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-ring';

const Row: Component<{ label: string; children: JSX.Element }> = (props) => (
  <div class='grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-3'>
    <span class='text-sm font-medium'>{props.label}</span>
    {props.children}
  </div>
);

const appearanceLabel = (appearance: ThemeAppearance): string =>
  appearance === 'light' ? m.theme_mode_light() : m.theme_mode_dark();

/** A segmented control: one track, the chosen side raised. */
const AppearanceToggle: Component<{ draft: ThemeDraft }> = (props) => (
  <div
    role='group'
    aria-label={m.theme_editor_appearance()}
    class='grid grid-cols-2 gap-0.5 rounded-lg bg-muted p-0.5'
  >
    <For each={APPEARANCES}>
      {(appearance) => (
        <button
          type='button'
          aria-pressed={props.draft.appearance() === appearance}
          class={cn(
            'h-7 cursor-pointer rounded-md text-sm font-medium transition-colors',
            props.draft.appearance() === appearance
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
          onClick={() => {
            props.draft.setAppearance(appearance);
          }}
        >
          {appearanceLabel(appearance)}
        </button>
      )}
    </For>
  </div>
);

const SimpleColors: Component<{ draft: ThemeDraft }> = (props) => (
  <div class='grid gap-1'>
    <ThemeColorField
      label={m.theme_role_background()}
      value={props.draft.colors().background}
      onChange={(value) => {
        props.draft.setSeed('background', value);
      }}
    />
    <ThemeColorField
      label={m.theme_role_accent()}
      value={props.draft.colors().primary}
      onChange={(value) => {
        props.draft.setSeed('primary', value);
      }}
    />
  </div>
);

const matchingGroups = (query: string): ThemeFamilyGroup[] => {
  const needle = query.trim().toLocaleLowerCase();
  return THEME_FAMILY_GROUPS.flatMap((group) => {
    const families = group.families.filter((family) =>
      family.label().toLocaleLowerCase().includes(needle),
    );
    return families.length > 0 ? [{ id: group.id, title: group.title, families }] : [];
  });
};

const AdvancedColors: Component<{ draft: ThemeDraft; query: string }> = (props) => (
  <div class='flex flex-col gap-5'>
    <For
      each={matchingGroups(props.query)}
      fallback={<p class='text-xs text-muted-foreground'>{m.theme_editor_no_matches()}</p>}
    >
      {(group) => (
        <section class='grid gap-1'>
          <h4 class='text-sm font-medium'>{group.title()}</h4>
          <For each={group.families}>
            {(family) => (
              <ThemeColorField
                label={family.label()}
                value={props.draft.colors()[family.role]}
                onChange={(value) => {
                  props.draft.setFamily(family, value);
                }}
              />
            )}
          </For>
        </section>
      )}
    </For>
  </div>
);

const AdvancedSwitch: Component<{ draft: ThemeDraft }> = (props) => (
  <label class='ml-auto flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium'>
    <span>{m.theme_editor_advanced()}</span>
    <Switch
      size='sm'
      checked={props.draft.advanced()}
      onCheckedChange={(details) => {
        props.draft.setAdvanced(details.checked);
      }}
    >
      <SwitchControl>
        <SwitchThumb />
      </SwitchControl>
    </Switch>
  </label>
);

const ColorsSection: Component<{ draft: ThemeDraft }> = (props) => {
  const [query, setQuery] = createSignal('');
  return (
    <section class='flex flex-col gap-3'>
      <div class='grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-3'>
        <div>
          <h3 class='text-sm font-medium'>{m.theme_editor_colors()}</h3>
          <Show when={!props.draft.advanced()}>
            <p class='text-xs text-muted-foreground'>{m.theme_editor_colors_hint()}</p>
          </Show>
        </div>
        <div class='flex min-w-0 items-center gap-3'>
          <Show when={props.draft.advanced()}>
            <input
              type='search'
              class={INPUT_CLASS}
              aria-label={m.theme_editor_filter()}
              placeholder={m.theme_editor_filter()}
              value={query()}
              onInput={(event) => {
                setQuery(event.currentTarget.value);
              }}
            />
          </Show>
          <AdvancedSwitch draft={props.draft} />
        </div>
      </div>
      <Show when={props.draft.advanced()} fallback={<SimpleColors draft={props.draft} />}>
        <AdvancedColors draft={props.draft} query={query()} />
      </Show>
    </section>
  );
};

/** Collapsed until asked for; a theme that already has CSS opens on it. */
const CssSection: Component<{ draft: ThemeDraft }> = (props) => {
  const [open, setOpen] = createSignal(props.draft.css() !== '');
  return (
    <section class='flex flex-col gap-2'>
      <button
        type='button'
        aria-expanded={open()}
        class='-ml-1 flex h-7 w-fit cursor-pointer items-center gap-1 rounded-md px-1 text-sm font-medium hover:bg-muted'
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        <ChevronIcon class={cn('size-4 transition-transform', open() && 'rotate-90')} />
        {m.theme_editor_css()}
      </button>
      <Show when={open()}>
        <p class='text-xs text-muted-foreground'>{m.theme_editor_css_hint()}</p>
        <textarea
          class='min-h-24 w-full resize-y rounded-lg border border-border bg-background p-2.5 font-mono text-xs outline-none focus:border-ring'
          rows={CSS_ROWS}
          aria-label={m.theme_editor_css()}
          spellcheck={false}
          value={props.draft.css()}
          onInput={(event) => {
            props.draft.setCss(event.currentTarget.value);
          }}
        />
      </Show>
    </section>
  );
};

/** Everything editable about a theme, top to bottom. */
export const ThemeEditorBody: Component<{ draft: ThemeDraft }> = (props) => (
  <div class='flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-3'>
    <Row label={m.theme_editor_name()}>
      <input
        type='text'
        class={INPUT_CLASS}
        aria-label={m.theme_editor_name()}
        placeholder={m.theme_editor_name_placeholder()}
        value={props.draft.name()}
        onInput={(event) => {
          props.draft.setName(event.currentTarget.value);
        }}
      />
    </Row>
    <Show when={props.draft.error()}>
      {(error) => (
        <p role='alert' class='text-sm text-destructive'>
          {error()}
        </p>
      )}
    </Show>
    <Row label={m.theme_editor_appearance()}>
      <AppearanceToggle draft={props.draft} />
    </Row>
    <ColorsSection draft={props.draft} />
    <CssSection draft={props.draft} />
  </div>
);
