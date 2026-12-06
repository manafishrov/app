import type { Component } from 'solid-js';

import { cn } from '@manafishrov/ui';
import { Button } from '@manafishrov/ui/button';
import AddIcon from '~icons/material-symbols/add';
import DeleteIcon from '~icons/material-symbols/delete-outline';

import type { OverlayLayout } from '@/stores/overlayTypes';

import { SettingAnchor } from '@/features/settings/search/SettingAnchor';
import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';
import { getActiveLayout } from '@/stores/overlayLayout';
import {
  createOverlayLayout,
  deleteOverlayLayout,
  isCustomLayout,
  isSwitchingLayout,
  renameOverlayLayout,
  switchOverlayLayout,
} from '@/stores/overlayLayoutSelection';
import { getRovOverlay } from '@/stores/rovOverlay';

const NAME_MAX_LENGTH = 48;
const ignore = (): number => Number.NaN;
/** Layouts live on the ROV, so changing them waits for a connection. */
const busy = (): boolean => isSwitchingLayout() || !connectionStatusStore.isConnected;
const layoutName = (layout: OverlayLayout): string =>
  layout.name === '' ? m.overlay_layout_untitled() : layout.name;

/** One tab per layout, and a plus that adds a copy of the one being edited. */
const LayoutTabs: Component<{ active: OverlayLayout }> = (props) => (
  <div
    role='group'
    aria-label={m.overlay_layout_choice_label()}
    class='flex flex-wrap items-center gap-1 rounded-lg bg-muted p-1'
  >
    <For each={getRovOverlay().layouts}>
      {(layout) => (
        <button
          type='button'
          aria-pressed={layout.id === props.active.id}
          class={cn(
            'h-8 max-w-48 cursor-pointer truncate rounded-md px-3 text-sm font-medium transition-colors',
            layout.id === props.active.id
              ? 'bg-background text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
          onClick={() => {
            switchOverlayLayout(layout.id);
          }}
        >
          {layoutName(layout)}
        </button>
      )}
    </For>
    <Button
      variant='ghost'
      size='icon-sm'
      disabled={busy()}
      aria-label={m.overlay_layout_new()}
      title={m.overlay_layout_new()}
      onClick={() => {
        createOverlayLayout(m.overlay_layout_copy_name({ name: props.active.name })).catch(ignore);
      }}
    >
      <AddIcon />
    </Button>
  </div>
);

/** A layout the operator made can be renamed and deleted; the factory ones only reset. */
const CustomLayoutDetails: Component<{ layout: OverlayLayout }> = (props) => (
  <div class='flex items-center gap-2'>
    <label class='flex min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground'>
      {m.overlay_layout_name_label()}
      <input
        type='text'
        class='h-8 w-64 max-w-full min-w-0 rounded-md border border-border bg-background px-2.5 text-sm text-foreground outline-none focus:border-ring disabled:opacity-60'
        placeholder={m.overlay_layout_untitled()}
        maxLength={NAME_MAX_LENGTH}
        disabled={busy()}
        value={props.layout.name}
        onChange={(event) => {
          renameOverlayLayout(props.layout.id, event.currentTarget.value.trim()).catch(ignore);
        }}
      />
    </label>
    <Button
      variant='ghost'
      size='sm'
      disabled={busy()}
      onClick={() => {
        deleteOverlayLayout(props.layout.id).catch(ignore);
      }}
    >
      <DeleteIcon />
      {m.overlay_layout_delete()}
    </Button>
  </div>
);

/** Picks the layout to edit, adds new ones, and names or deletes the operator's own. */
export const LayoutManager: Component = () => {
  const active = createMemo(() => getActiveLayout(getRovOverlay()));
  return (
    <Show when={active()}>
      {(layout) => (
        <div class='flex flex-col gap-2'>
          <LayoutTabs active={layout()} />
          <Show when={isCustomLayout(layout().id)}>
            <SettingAnchor id='view.layoutName'>
              <CustomLayoutDetails layout={layout()} />
            </SettingAnchor>
          </Show>
        </div>
      )}
    </Show>
  );
};
