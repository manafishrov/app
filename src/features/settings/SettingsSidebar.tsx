import type { Accessor, Component, Setter } from 'solid-js';

import { TextInput, TextInputControl, TextInputInput } from '@manafishrov/ui/text-input';
import { Link } from '@tanstack/solid-router';
import ArrowBackIcon from '~icons/material-symbols/arrow-back';

import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';

import { getSettingsGroups, type SidebarItem, type SettingsGroup } from './settingsSections';

type IndexProps = { query: Accessor<string>; setQuery: Setter<string>; close: () => void };
const SettingsGroupLinks: Component<{
  group: SettingsGroup;
  matches: (item: SidebarItem) => boolean;
  close: () => void;
}> = (props) => (
  <Show when={props.group.items.some(props.matches)}>
    <section class='settings-nav-group'>
      <h2>{props.group.title}</h2>
      <Show when={props.group.connectedOnly && !connectionStatusStore.isConnected}>
        <p class='settings-offline-note'>{m.settings_vehicle_offline()}</p>
      </Show>
      <For each={props.group.items.filter(props.matches)}>
        {(item) => (
          <Show
            when={!props.group.connectedOnly || connectionStatusStore.isConnected}
            fallback={
              <span class='settings-nav-item settings-nav-disabled' aria-disabled='true'>
                <item.Icon aria-hidden='true' />
                <span>{item.label()}</span>
              </span>
            }
          >
            <Link
              to={item.to}
              class='settings-nav-item'
              activeOptions={{ exact: true }}
              onClick={props.close}
              activeProps={{ 'aria-current': 'page' }}
              aria-label={item.ariaLabel()}
              title={item.label()}
            >
              <item.Icon aria-hidden='true' />
              <span>{item.label()}</span>
            </Link>
          </Show>
        )}
      </For>
    </section>
  </Show>
);

const SettingsIndex: Component<IndexProps> = (props) => {
  const matches = (item: SidebarItem): boolean => {
    const query = props.query().trim().toLocaleLowerCase();
    return [item.label(), item.searchTerms ? item.searchTerms() : ''].some((text) =>
      text.toLocaleLowerCase().includes(query),
    );
  };
  return (
    <>
      <div class='settings-search'>
        <TextInput>
          <TextInputControl>
            <TextInputInput
              type='search'
              aria-label={m.settings_find_section()}
              placeholder={m.settings_find_section()}
              value={props.query()}
              onInput={(event) => {
                props.setQuery(event.currentTarget.value);
              }}
            />
          </TextInputControl>
        </TextInput>
      </div>
      <nav aria-label={m.settings_sections_label()} class='settings-index'>
        <For each={getSettingsGroups()}>
          {(group) => <SettingsGroupLinks group={group} matches={matches} close={props.close} />}
        </For>
        <Show when={!getSettingsGroups().some((group) => group.items.some(matches))}>
          <p class='p-3 text-sm text-muted-foreground'>{m.settings_no_sections()}</p>
        </Show>
      </nav>
    </>
  );
};

/**
 * The settings index. On a wide window it is a labelled list with search; on a
 * narrow one it folds into a slim rail of icons so the page keeps the width.
 */
export const SettingsSidebar: Component = () => {
  const [query, setQuery] = createSignal('');
  const close = (): void => {
    setQuery('');
  };
  return (
    <aside class='settings-nav'>
      <Link to='/' class='settings-back' aria-label={m.common_back()} title={m.common_back()}>
        <ArrowBackIcon aria-hidden='true' />
        <span>{m.common_back()}</span>
      </Link>
      <div class='settings-nav-title'>{m.common_settings()}</div>
      <SettingsIndex query={query} setQuery={setQuery} close={close} />
    </aside>
  );
};
