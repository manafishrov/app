import type { Accessor, Component } from 'solid-js';

import { Link, useNavigate } from '@tanstack/solid-router';
import ArrowBackIcon from '~icons/material-symbols/arrow-back';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';

import { SettingsSearch } from './search/SettingsSearch';
import { SettingsSearchDialog } from './search/SettingsSearchDialog';
import { getSettingsGroups, type SidebarItem, type SettingsGroup } from './settingsSections';

type IndexProps = {
  query: Accessor<string>;
  setQuery: (query: string) => void;
  navigate: (to: SidebarItem['to']) => void;
};
const SettingsGroupLinks: Component<{ group: SettingsGroup }> = (props) => (
  <Show when={props.group.items.length > 0}>
    <section class='settings-nav-group'>
      <h2>{props.group.title}</h2>
      <Show when={props.group.connectedOnly && !connectionStatusStore.isConnected}>
        <p class='settings-offline-note'>{m.settings_vehicle_offline()}</p>
      </Show>
      <For each={props.group.items}>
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

const SettingsIndex: Component<IndexProps> = (props) => (
  <>
    <SettingsSearch query={props.query} setQuery={props.setQuery} navigate={props.navigate} />
    {/* Stays mounted: a narrow window hides the search but must keep its icon rail. */}
    <nav
      aria-label={m.settings_sections_label()}
      class='settings-index'
      data-searching={String(props.query().trim() !== '')}
    >
      <For each={getSettingsGroups()}>{(group) => <SettingsGroupLinks group={group} />}</For>
    </nav>
  </>
);

/**
 * The settings index. On a wide window it is a labelled list with search; on a
 * narrow one it folds into a slim rail of icons so the page keeps the width,
 * and search opens in a dialog.
 */
export const SettingsSidebar: Component = () => {
  const [query, setQuery] = createSignal('');
  const routerNavigate = useNavigate();
  const navigate = (to: SidebarItem['to']): void => {
    routerNavigate({ to }).catch(logError);
  };
  return (
    <aside class='settings-nav'>
      <Link to='/' class='settings-back' aria-label={m.common_back()} title={m.common_back()}>
        <ArrowBackIcon aria-hidden='true' />
        <span>{m.common_back()}</span>
      </Link>
      <div class='settings-nav-title'>{m.common_settings()}</div>
      <SettingsSearchDialog navigate={navigate} />
      <SettingsIndex query={query} setQuery={setQuery} navigate={navigate} />
    </aside>
  );
};
