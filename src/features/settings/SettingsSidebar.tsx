import type { Accessor, Component, Setter } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverPositioner,
  PopoverTrigger,
  PopoverTitle,
} from '@manafishrov/ui/popover';
import { TextInput, TextInputControl, TextInputInput } from '@manafishrov/ui/text-input';
import { Link, useLocation } from '@tanstack/solid-router';
import { Portal } from 'solid-js/web';
import ArrowBackIcon from '~icons/material-symbols/arrow-back';

import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';

import {
  getSettingsGroups,
  settingsLocationLabel,
  type SidebarItem,
  type SettingsGroup,
} from './settingsSections';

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
  const matches = (item: SidebarItem): boolean =>
    item.label().toLocaleLowerCase().includes(props.query().trim().toLocaleLowerCase());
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

const SectionPicker: Component<IndexProps> = (props) => {
  const location = useLocation();
  const [open, setOpen] = createSignal(false);
  const close = (): void => {
    setOpen(false);
    props.close();
  };
  return (
    <Popover
      open={open()}
      onOpenChange={(details) => {
        setOpen(details.open);
      }}
      positioning={{ placement: 'bottom-end' }}
    >
      <PopoverTrigger
        asChild={(trigger) => (
          <Button {...trigger()} variant='outline' class='settings-section-picker'>
            <span>
              <span class='instrument-label'>{m.common_settings()}</span>
              <span>{settingsLocationLabel(location().pathname)}</span>
            </span>
            <span aria-hidden='true'>⌄</span>
          </Button>
        )}
      />
      <Portal>
        <PopoverPositioner>
          <PopoverContent class='settings-section-menu'>
            <PopoverTitle class='mb-3 font-semibold'>{m.settings_sections_label()}</PopoverTitle>
            <SettingsIndex query={props.query} setQuery={props.setQuery} close={close} />
          </PopoverContent>
        </PopoverPositioner>
      </Portal>
    </Popover>
  );
};

export const SettingsSidebar: Component = () => {
  const [query, setQuery] = createSignal('');
  const close = (): void => {
    setQuery('');
  };
  return (
    <>
      <aside class='settings-nav'>
        <Link to='/' class='settings-back'>
          <ArrowBackIcon aria-hidden='true' />
          {m.cockpit_back_to_cockpit()}
        </Link>
        <div class='settings-nav-title'>{m.common_settings()}</div>
        <SettingsIndex query={query} setQuery={setQuery} close={close} />
      </aside>
      <header class='settings-mobile-nav'>
        <Link to='/' class='settings-back' aria-label={m.cockpit_back_to_cockpit()}>
          <ArrowBackIcon aria-hidden='true' />
          <span>{m.cockpit_cockpit()}</span>
        </Link>
        <SectionPicker query={query} setQuery={setQuery} close={close} />
      </header>
    </>
  );
};
