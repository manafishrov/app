import type { Component, ComponentProps } from 'solid-js';

import { connectionStatusStore } from '@/stores/connectionStatus';

import type { SettingEntry } from './settingEntry';

import { getSettingsGroups, type SettingsGroup, type SidebarItem } from '../settingsSections';
import { MatchRank, rankSearchResults, type SearchText } from './matchSettings';
import { SETTING_ENTRIES } from './settingsIndex';

type Searchable = {
  key: string;
  page: SidebarItem;
  group: SettingsGroup;
  setting: SettingEntry | null;
};

export type SearchResult = {
  key: string;
  to: SidebarItem['to'];
  label: string;
  /** Where it lives: the group for a page, the page and its part for a setting. */
  context: string;
  /** The description, shown when it is why the result matched. */
  snippet: string | null;
  Icon: Component<ComponentProps<'svg'>>;
  /** Vehicle pages wait for a connection, as in the section list. */
  disabled: boolean;
  setting: SettingEntry | null;
};

const searchables = (): Searchable[] => {
  const pages = getSettingsGroups().flatMap((group) =>
    group.items.map((page) => ({ key: page.to, page, group, setting: null })),
  );
  const settings = SETTING_ENTRIES.flatMap((setting): Searchable[] => {
    const owner = pages.find((page) => page.page.to === setting.to);
    return owner && setting.available !== false ? [{ ...owner, key: setting.id, setting }] : [];
  });
  return [...pages, ...settings];
};

const settingContext = (page: SidebarItem, setting: SettingEntry): string =>
  setting.group ? `${page.label()} › ${setting.group()}` : page.label();

const searchText = (item: Searchable): SearchText =>
  item.setting
    ? {
        label: item.setting.label(),
        terms: (item.setting.terms ?? []).map((term) => term()).join(' '),
        description: item.setting.description ? item.setting.description() : '',
        context: settingContext(item.page, item.setting),
      }
    : {
        label: item.page.label(),
        terms: item.page.searchTerms ? item.page.searchTerms() : '',
        description: '',
        context: item.group.title,
      };

/** Pages and settings matching the query, best first; pages lead among equals. */
export const searchSettings = (query: string): SearchResult[] =>
  rankSearchResults(query, searchables(), searchText).map(({ item, rank }) => {
    const text = searchText(item);
    return {
      key: item.key,
      to: item.page.to,
      label: text.label,
      context: text.context,
      snippet: rank === MatchRank.description && text.description !== '' ? text.description : null,
      Icon: item.page.Icon,
      disabled:
        (item.group.connectedOnly || Boolean(item.setting && item.setting.requiresConnection)) &&
        !connectionStatusStore.isConnected,
      setting: item.setting,
    };
  });
