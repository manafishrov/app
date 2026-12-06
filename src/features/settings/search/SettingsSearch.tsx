import { TextInput, TextInputControl, TextInputInput } from '@manafishrov/ui/text-input';
import { createUniqueId, type Accessor, type Component, type JSXElement } from 'solid-js';

import * as m from '@/paraglide/messages';

import type { SidebarItem } from '../settingsSections';

import { setControlsTab } from '../input/controlsTab';
import { requestSettingReveal } from './revealSetting';
import { searchSettings, type SearchResult } from './searchResults';

type SettingsSearchProps = {
  query: Accessor<string>;
  setQuery: (query: string) => void;
  navigate: (to: SidebarItem['to']) => void;
  /** Runs after a result is chosen, before navigating. */
  onChoose?: () => void;
  inputRef?: (input: HTMLInputElement) => void;
};

type Direction = 'next' | 'previous';

const NO_OPTION = -1;
const [undef] = [] as undefined[];

const isEnabled = (results: SearchResult[], index: number): boolean =>
  results.some((result, position) => position === index && !result.disabled);

/** Walks from the active option in the direction, wrapping, to the next enabled one. */
const nextEnabled = (results: SearchResult[], active: number, direction: Direction): number => {
  const count = results.length;
  const step = direction === 'next' ? 1 : NO_OPTION;
  const start = active === NO_OPTION && direction === 'next' ? count - 1 : Math.max(active, 0);
  const order = Array.from(
    { length: count },
    (_, offset) => (((start + step * (offset + 1)) % count) + count) % count,
  );
  return order.find((index) => isEnabled(results, index)) ?? NO_OPTION;
};

/** The active option of the listbox, kept on an enabled result and in view. */
const createActiveOption = (
  results: Accessor<SearchResult[]>,
  listbox: Accessor<HTMLElement | undefined>,
): {
  active: Accessor<number>;
  setActive: (index: number) => void;
  move: (to: Direction) => void;
} => {
  const [active, setActive] = createSignal(NO_OPTION);
  createEffect(
    on(results, (list) => {
      setActive(nextEnabled(list, NO_OPTION, 'next'));
    }),
  );
  createEffect(() => {
    active();
    const element = listbox();
    const option = element ? element.querySelector('[aria-selected="true"]') : null;
    if (option && typeof option.scrollIntoView === 'function') {
      option.scrollIntoView({ block: 'nearest' });
    }
  });
  return {
    active,
    setActive,
    move: (to: Direction): void => {
      setActive(nextEnabled(results(), active(), to));
    },
  };
};

const ResultOption: Component<{
  id: string;
  result: SearchResult;
  active: boolean;
  onActivate: () => void;
  onChoose: () => void;
}> = (props) => (
  <li
    id={props.id}
    role='option'
    aria-selected={props.active}
    aria-disabled={props.result.disabled ? 'true' : undef}
    class='settings-result'
    onPointerMove={() => {
      if (!props.result.disabled) {
        props.onActivate();
      }
    }}
    // Keeps focus in the search box, as with keyboard selection.
    onMouseDown={(event) => {
      event.preventDefault();
    }}
    onClick={props.onChoose}
  >
    <props.result.Icon aria-hidden='true' />
    <span class='settings-result-text'>
      <span class='settings-result-label'>{props.result.label}</span>
      <span class='settings-result-context'>{props.result.context}</span>
      <Show when={props.result.snippet}>
        {(snippet) => <span class='settings-result-snippet'>{snippet()}</span>}
      </Show>
    </span>
  </li>
);

const ResultList: Component<{
  id: string;
  results: SearchResult[];
  active: number;
  optionId: (index: number) => string;
  ref: (element: HTMLElement) => void;
  onActivate: (index: number) => void;
  onChoose: (result: SearchResult) => void;
}> = (props) => (
  <div class='settings-results'>
    <Show when={props.results.some((result) => result.disabled)}>
      <p class='settings-offline-note'>{m.settings_vehicle_offline()}</p>
    </Show>
    <Show
      when={props.results.length > 0}
      fallback={
        <p role='status' class='p-3 text-sm text-muted-foreground'>
          {m.settings_no_sections()}
        </p>
      }
    >
      <ul
        ref={props.ref}
        id={props.id}
        role='listbox'
        aria-label={m.settings_search_results_label()}
      >
        <For each={props.results}>
          {(result, index): JSXElement => (
            <ResultOption
              id={props.optionId(index())}
              result={result}
              active={props.active === index()}
              onActivate={() => {
                props.onActivate(index());
              }}
              onChoose={() => {
                props.onChoose(result);
              }}
            />
          )}
        </For>
      </ul>
    </Show>
  </div>
);

/** Opens a result: its Controls tab, then the page, then the setting once it renders. */
const chooseResult = (props: SettingsSearchProps, result: SearchResult): void => {
  if (result.disabled) {
    return;
  }
  if (result.setting) {
    if (result.setting.tab) {
      setControlsTab(result.setting.tab);
    }
    requestSettingReveal(result.setting);
  }
  props.setQuery('');
  if (props.onChoose) {
    props.onChoose();
  }
  props.navigate(result.to);
};

const SearchInput: Component<{
  query: string;
  listboxId: string;
  expanded: boolean;
  activeId: string | null;
  ref: ((input: HTMLInputElement) => void) | undefined;
  onInput: (query: string) => void;
  onKeyDown: (event: KeyboardEvent) => void;
}> = (props) => (
  <div class='settings-search'>
    <TextInput>
      <TextInputControl>
        <TextInputInput
          ref={props.ref}
          type='search'
          role='combobox'
          aria-label={m.settings_find_section()}
          aria-expanded={props.expanded}
          aria-controls={props.expanded ? props.listboxId : undef}
          aria-autocomplete='list'
          aria-activedescendant={props.activeId ?? undef}
          placeholder={m.settings_find_section()}
          value={props.query}
          onInput={(event) => {
            props.onInput(event.currentTarget.value);
          }}
          onKeyDown={props.onKeyDown}
        />
      </TextInputControl>
    </TextInput>
  </div>
);

/** Arrows move through results, Enter opens the active one, Escape clears the query. */
const handleSearchKey = (
  event: KeyboardEvent,
  context: {
    props: SettingsSearchProps;
    option: ReturnType<typeof createActiveOption>;
    result: SearchResult | undefined;
  },
): void => {
  // Keys that confirm or move an input method's composition are not for search.
  if (event.isComposing) {
    return;
  }
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    context.option.move(event.key === 'ArrowDown' ? 'next' : 'previous');
  } else if (event.key === 'Enter' && context.result) {
    event.preventDefault();
    chooseResult(context.props, context.result);
  } else if (event.key === 'Escape' && context.props.query().trim() !== '') {
    // Clears first; a second Escape reaches whatever holds the search, such as a dialog.
    event.preventDefault();
    event.stopPropagation();
    context.props.setQuery('');
  }
};

/**
 * Finds settings pages and the individual settings on them. The input is a
 * combobox over a listbox of results: arrows move, Enter opens, Escape clears.
 */
export const SettingsSearch: Component<SettingsSearchProps> = (props) => {
  const listboxId = createUniqueId();
  const optionId = (index: number): string => `${listboxId}-${String(index)}`;
  const searching = (): boolean => props.query().trim() !== '';
  const results = createMemo(() => (searching() ? searchSettings(props.query()) : []));
  const [listbox, setListbox] = createSignal<HTMLElement>();
  const option = createActiveOption(results, listbox);

  const onKeyDown = (event: KeyboardEvent): void => {
    handleSearchKey(event, { props, option, result: results()[option.active()] });
  };

  return (
    <>
      <SearchInput
        query={props.query()}
        listboxId={listboxId}
        // The listbox only exists while there are results to list.
        expanded={results().length > 0}
        activeId={searching() && option.active() !== NO_OPTION ? optionId(option.active()) : null}
        ref={props.inputRef}
        onInput={props.setQuery}
        onKeyDown={onKeyDown}
      />
      <Show when={searching()}>
        <ResultList
          id={listboxId}
          results={results()}
          active={option.active()}
          optionId={optionId}
          ref={setListbox}
          onActivate={option.setActive}
          onChoose={(result) => {
            chooseResult(props, result);
          }}
        />
      </Show>
    </>
  );
};
