import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import AddIcon from '~icons/material-symbols/add';
import DeleteIcon from '~icons/material-symbols/delete-outline';

import * as m from '@/paraglide/messages';
import { connectionStatusStore } from '@/stores/connectionStatus';
import { getActiveLayout } from '@/stores/overlayLayout';
import {
  createOverlayLayout,
  deleteOverlayLayout,
  isCustomLayout,
  isSwitchingLayout,
  renameOverlayLayout,
} from '@/stores/overlayLayoutSelection';
import { getRovOverlay } from '@/stores/rovOverlay';

const ignore = (): number => Number.NaN;
const busy = (): boolean => isSwitchingLayout() || !connectionStatusStore.isConnected;

/**
 * Names the layout being edited, adds new ones and deletes the user's own.
 * Layouts live on the ROV, so all of it waits for a connection.
 */
export const LayoutManager: Component = () => {
  const active = createMemo(() => getActiveLayout(getRovOverlay()));
  return (
    <Show when={active()}>
      {(layout) => (
        <div class='flex flex-wrap items-center gap-2'>
          <input
            type='text'
            class='h-8 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2.5 text-sm outline-none focus:border-ring disabled:opacity-60'
            aria-label={m.overlay_layout_name_label()}
            placeholder={m.overlay_layout_untitled()}
            maxLength={48}
            disabled={busy()}
            value={layout().name}
            onChange={(event) => {
              renameOverlayLayout(layout().id, event.currentTarget.value.trim()).catch(ignore);
            }}
          />
          <Button
            variant='outline'
            size='sm'
            disabled={busy()}
            onClick={() => {
              createOverlayLayout(m.overlay_layout_copy_name({ name: layout().name })).catch(
                ignore,
              );
            }}
          >
            <AddIcon />
            {m.overlay_layout_new()}
          </Button>
          <Show when={isCustomLayout(layout().id)}>
            <Button
              variant='outline'
              size='sm'
              disabled={busy()}
              onClick={() => {
                deleteOverlayLayout(layout().id).catch(ignore);
              }}
            >
              <DeleteIcon />
              {m.overlay_layout_delete()}
            </Button>
          </Show>
        </div>
      )}
    </Show>
  );
};
