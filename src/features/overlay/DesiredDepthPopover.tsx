import { Button } from '@manafishrov/ui/button';
import {
  NumberInput,
  NumberInputControl,
  NumberInputInput,
  NumberInputLabel,
  NumberInputIncrementTrigger,
  NumberInputDecrementTrigger,
} from '@manafishrov/ui/number-input';
import {
  Popover,
  PopoverContent,
  PopoverPositioner,
  PopoverTrigger,
  PopoverTitle,
} from '@manafishrov/ui/popover';
import { createUniqueId, type JSXElement } from 'solid-js';
import { Portal } from 'solid-js/web';

import { logError } from '@/lib/log';
import * as m from '@/paraglide/messages';
import { configStore } from '@/stores/config';
import {
  closeDesiredDepthPopup,
  clearPendingDesiredDepthSync,
  desiredDepthPopupStore,
  openDesiredDepthPopup,
  registerDesiredDepthAnchor,
  setDesiredDepthDraft,
  syncDesiredDepthDraft,
} from '@/stores/desiredDepthPopup';
import { rovTelemetryStore } from '@/stores/rovTelemetry';
import { playConfirmHaptic } from '@/tauri/gamepad';

const close = (): void => {
  closeDesiredDepthPopup().catch(logError);
};
const applyAndClose = (): void => {
  const anchor = desiredDepthPopupStore.anchorId;
  clearPendingDesiredDepthSync();
  syncDesiredDepthDraft()
    .then(() => {
      if (
        desiredDepthPopupStore.isOpen &&
        desiredDepthPopupStore.anchorId === anchor &&
        desiredDepthPopupStore.error === null
      ) {
        close();
      }
    })
    .catch(logError);
};
const DepthInput = (props: { setInput: (input: HTMLInputElement) => void }): JSXElement => (
  <NumberInput
    value={desiredDepthPopupStore.draftDepth}
    onValueChange={(details) => {
      setDesiredDepthDraft(details.value);
    }}
    step={0.1}
    min={0}
    formatOptions={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
  >
    <NumberInputLabel class='sr-only'>{m.overlay_desired_depth_label()}</NumberInputLabel>
    <NumberInputControl class='h-11'>
      <NumberInputDecrementTrigger
        class='min-h-11 min-w-11'
        aria-label={m.cockpit_decrease_depth()}
      >
        −
      </NumberInputDecrementTrigger>
      <NumberInputInput
        ref={props.setInput}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
      />
      <NumberInputIncrementTrigger
        class='min-h-11 min-w-11'
        aria-label={m.cockpit_increase_depth()}
      >
        +
      </NumberInputIncrementTrigger>
    </NumberInputControl>
  </NumberInput>
);

const DepthFeedback = (): JSXElement => (
  <>
    <Show when={desiredDepthPopupStore.pending}>
      <p role='status' class='mt-2 text-xs'>
        {m.cockpit_depth_pending()}
      </p>
    </Show>
    <Show when={desiredDepthPopupStore.error}>
      {(error) => (
        <div class='mt-3'>
          <p role='alert' class='text-sm text-destructive'>
            {error()}
          </p>
        </div>
      )}
    </Show>
  </>
);

const DepthEditor = (props: { setInput: (input: HTMLInputElement) => void }): JSXElement => (
  <>
    <div class='depth-editor-scroll'>
      <PopoverTitle class='mb-3 text-sm font-semibold'>
        {m.overlay_desired_depth_label()}
      </PopoverTitle>
      <DepthInput setInput={props.setInput} />
      <p class='mt-2 text-xs text-muted-foreground'>{m.cockpit_depth_live_adjustment()}</p>
      <DepthFeedback />
    </div>
    <div class='depth-editor-footer'>
      <Show when={desiredDepthPopupStore.error}>
        <Button
          variant='outline'
          class='min-h-11'
          onClick={() => {
            syncDesiredDepthDraft().catch(logError);
          }}
        >
          {m.cockpit_depth_retry()}
        </Button>
      </Show>
      <Button class='min-h-11' disabled={desiredDepthPopupStore.pending} onClick={applyAndClose}>
        {m.cockpit_done()}
      </Button>
    </div>
  </>
);

const DepthPanel = (props: {
  open: boolean;
  setInput: (input: HTMLInputElement) => void;
}): JSXElement => (
  <Show when={props.open}>
    <Portal>
      <PopoverPositioner class='depth-positioner'>
        <PopoverContent
          class='depth-adjustment w-72 max-w-[calc(100vw-1.5rem)]'
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              applyAndClose();
            }
          }}
        >
          <DepthEditor setInput={props.setInput} />
        </PopoverContent>
      </PopoverPositioner>
    </Portal>
  </Show>
);

type DesiredDepthPopoverProps = {
  children: JSXElement;
  class?: string;
  disabled?: boolean;
  defaultAnchor?: boolean;
  side?: 'top' | 'bottom';
};

const useDepthAnchor = (id: string, enabled: () => boolean): (() => boolean) => {
  const isOpen = (): boolean =>
    desiredDepthPopupStore.isOpen && desiredDepthPopupStore.anchorId === id;
  let unregister: (() => void) | null = null;
  onMount(() => {
    if (enabled()) {
      unregister = registerDesiredDepthAnchor(id);
    }
  });
  onCleanup(() => {
    if (isOpen()) {
      close();
    }
    if (unregister !== null) {
      unregister();
    }
  });
  return isOpen;
};

export const DesiredDepthPopover = (props: DesiredDepthPopoverProps): JSXElement => {
  const anchorId = createUniqueId();
  const [input, setInput] = createSignal<HTMLInputElement>();
  const [trigger, setTrigger] = createSignal<HTMLButtonElement>();
  const isOpen = useDepthAnchor(anchorId, () => props.defaultAnchor !== false);
  return (
    <Popover
      open={isOpen()}
      initialFocusEl={() => input() ?? null}
      finalFocusEl={() => trigger() ?? null}
      positioning={{
        placement: props.side === 'bottom' ? 'bottom-start' : 'top-end',
        gutter: 8,
        overflowPadding: 12,
      }}
      onOpenChange={(details) => {
        if (!details.open) {
          close();
          return;
        }
        playConfirmHaptic(configStore.selectedGamepadId);
        openDesiredDepthPopup(rovTelemetryStore.desiredDepth, anchorId);
      }}
    >
      <div class={`pointer-events-auto relative inline-flex ${props.class ?? ''}`}>
        <PopoverTrigger
          asChild={(triggerProps) => (
            <button
              {...triggerProps()}
              ref={setTrigger}
              type='button'
              disabled={props.disabled}
              aria-label={m.overlay_desired_depth_label()}
              class='w-full cursor-pointer text-left disabled:cursor-default disabled:opacity-60'
            >
              {props.children}
            </button>
          )}
        />
      </div>
      <DepthPanel open={isOpen()} setInput={setInput} />
    </Popover>
  );
};
