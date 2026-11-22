import type { Component, JSX } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import { Switch, SwitchControl, SwitchThumb } from '@manafishrov/ui/switch';
import {
  TextInput,
  TextInputArea,
  TextInputControl,
  TextInputInput,
} from '@manafishrov/ui/text-input';

import * as m from '@/paraglide/messages';

import type { ThemeDraft } from './draft';

import { THEME_FAMILY_GROUPS, type ThemeAppearance, type ThemeFamilyGroup } from './roles';
import { ThemeColorField } from './ThemeColorField';
import { APPEARANCES } from './themes';

const CSS_ROWS = 4;

const Row: Component<{ label: string; children: JSX.Element }> = (props) => (
  <div class='grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-3'>
    <span class='text-sm font-medium'>{props.label}</span>
    {props.children}
  </div>
);

const appearanceLabel = (appearance: ThemeAppearance): string =>
  appearance === 'light' ? m.theme_mode_light() : m.theme_mode_dark();

const AppearanceToggle: Component<{ draft: ThemeDraft }> = (props) => (
  <div role='group' aria-label={m.theme_editor_appearance()} class='grid grid-cols-2 gap-1'>
    <For each={APPEARANCES}>
      {(appearance) => (
        <Button
          size='sm'
          variant={props.draft.appearance() === appearance ? 'secondary' : 'ghost'}
          aria-pressed={props.draft.appearance() === appearance}
          onClick={() => {
            props.draft.setAppearance(appearance);
          }}
        >
          {appearanceLabel(appearance)}
        </Button>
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
  <div class='flex flex-col gap-4'>
    <For
      each={matchingGroups(props.query)}
      fallback={<p class='text-xs text-muted-foreground'>{m.theme_editor_no_matches()}</p>}
    >
      {(group) => (
        <section class='grid gap-1'>
          <h4 class='text-xs font-medium text-muted-foreground'>{group.title()}</h4>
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

const ColorsSection: Component<{ draft: ThemeDraft }> = (props) => {
  const [query, setQuery] = createSignal('');
  return (
    <section class='flex flex-col gap-2'>
      <div class='flex items-start justify-between gap-3'>
        <div>
          <h3 class='text-sm font-medium'>{m.theme_editor_colors()}</h3>
          <Show when={!props.draft.advanced()}>
            <p class='text-xs text-muted-foreground'>{m.theme_editor_colors_hint()}</p>
          </Show>
        </div>
        <label class='flex cursor-pointer items-center gap-2 text-sm font-medium'>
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
      </div>
      <Show when={props.draft.advanced()} fallback={<SimpleColors draft={props.draft} />}>
        <TextInput>
          <TextInputControl>
            <TextInputInput
              type='search'
              aria-label={m.theme_editor_filter()}
              placeholder={m.theme_editor_filter()}
              value={query()}
              onInput={(event) => {
                setQuery(event.currentTarget.value);
              }}
            />
          </TextInputControl>
        </TextInput>
        <AdvancedColors draft={props.draft} query={query()} />
      </Show>
    </section>
  );
};

const CssSection: Component<{ draft: ThemeDraft }> = (props) => (
  <section class='flex flex-col gap-1'>
    <h3 class='text-sm font-medium'>{m.theme_editor_css()}</h3>
    <p class='text-xs text-muted-foreground'>{m.theme_editor_css_hint()}</p>
    <TextInput>
      <TextInputControl>
        <TextInputArea
          class='font-mono text-xs'
          rows={CSS_ROWS}
          aria-label={m.theme_editor_css()}
          spellcheck={false}
          value={props.draft.css()}
          onInput={(event) => {
            props.draft.setCss(event.currentTarget.value);
          }}
        />
      </TextInputControl>
    </TextInput>
  </section>
);

/** Everything editable about a theme, top to bottom. */
export const ThemeEditorBody: Component<{ draft: ThemeDraft }> = (props) => (
  <div class='flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain p-3'>
    <Row label={m.theme_editor_name()}>
      <TextInput>
        <TextInputControl>
          <TextInputInput
            aria-label={m.theme_editor_name()}
            placeholder={m.theme_editor_name_placeholder()}
            value={props.draft.name()}
            onInput={(event) => {
              props.draft.setName(event.currentTarget.value);
            }}
          />
        </TextInputControl>
      </TextInput>
    </Row>
    <Row label={m.theme_editor_appearance()}>
      <AppearanceToggle draft={props.draft} />
    </Row>
    <ColorsSection draft={props.draft} />
    <CssSection draft={props.draft} />
  </div>
);
