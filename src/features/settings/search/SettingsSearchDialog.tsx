import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import {
  Dialog,
  DialogContent,
  DialogOverlay,
  DialogPositioner,
  DialogTitle,
} from '@manafishrov/ui/dialog';
import { Portal } from 'solid-js/web';
import SearchIcon from '~icons/material-symbols/search';

import * as m from '@/paraglide/messages';

import type { SidebarItem } from '../settingsSections';

import { SettingsSearch } from './SettingsSearch';

const OpenSearchButton: Component<{ onClick: () => void }> = (props) => (
  <Button
    variant='ghost'
    size='icon'
    class='settings-search-button'
    aria-label={m.settings_search_open()}
    title={m.settings_search_open()}
    onClick={props.onClick}
  >
    <SearchIcon aria-hidden='true' />
  </Button>
);

/**
 * The narrow settings rail has no room for the search box, so it opens search
 * in a dialog at the top of the screen instead.
 */
export const SettingsSearchDialog: Component<{ navigate: (to: SidebarItem['to']) => void }> = (
  props,
) => {
  const [open, setOpen] = createSignal(false);
  const [query, setQuery] = createSignal('');
  const [input, setInput] = createSignal<HTMLInputElement>();
  return (
    <>
      <OpenSearchButton
        onClick={() => {
          setOpen(true);
        }}
      />
      <Dialog
        open={open()}
        lazyMount
        unmountOnExit
        initialFocusEl={() => input() ?? null}
        // The first Escape clears the search box; the next one closes the dialog.
        onEscapeKeyDown={(event) => {
          if (query().trim() !== '') {
            event.preventDefault();
          }
        }}
        onOpenChange={(details) => {
          setOpen(details.open);
          setQuery('');
        }}
      >
        <Portal>
          <DialogOverlay />
          <DialogPositioner class='settings-search-dialog-positioner'>
            <DialogContent class='settings-search-dialog'>
              <DialogTitle class='sr-only'>{m.settings_search_open()}</DialogTitle>
              <SettingsSearch
                query={query}
                setQuery={setQuery}
                navigate={props.navigate}
                inputRef={setInput}
                onChoose={() => {
                  setOpen(false);
                }}
              />
            </DialogContent>
          </DialogPositioner>
        </Portal>
      </Dialog>
    </>
  );
};
