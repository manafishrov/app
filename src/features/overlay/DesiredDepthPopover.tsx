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
  holdAtDraftDepth,
  releaseDepthHold,
  clearPendingDesiredDepthSync,
  desiredDepthPopupStore,
  openDesiredDepthPopup,
  registerDesiredDepthAnchor,
  setDesiredDepthDraft,
  syncDesiredDepthDraft,
} from '@/stores/desiredDepthPopup';
import { rovStatusStore } from '@/stores/rovStatus';
import { playConfirmHaptic } from '@/tauri/gamepad';

const [undef] = [] as undefined[];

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
const closeIfDone = (done: boolean): void => {
  if (done) {
    close();
  }
};
/** Enter and the primary button do the same thing: confirm a held target, or hold. */
const confirm = (): void => {
  if (rovStatusStore.depthHold) {
    applyAndClose();
    return;
  }
  holdAtDraftDepth().then(closeIfDone).catch(logError);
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
    <NumberInputControl class='depth-editor-input'>
      <NumberInputDecrementTrigger aria-label={m.cockpit_decrease_depth()}>
        −
      </NumberInputDecrementTrigger>
      <NumberInputInput
        ref={props.setInput}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
        onKeyDown={(event) => {
          // Only from the field: buttons keep their own Enter activation.
          if (event.key === 'Enter') {
            event.preventDefault();
            confirm();
          }
        }}
      />
      <NumberInputIncrementTrigger aria-label={m.cockpit_increase_depth()}>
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

const HoldActions = (): JSXElement => (
  <>
    <Show when={rovStatusStore.depthHold}>
      <Button
        variant='ghost'
        onClick={() => {
          releaseDepthHold().then(closeIfDone).catch(logError);
        }}
      >
        {m.cockpit_depth_hold_release()}
      </Button>
    </Show>
    <Button
      class='depth-editor-primary'
      disabled={desiredDepthPopupStore.pending}
      onClick={confirm}
    >
      {rovStatusStore.depthHold
        ? m.cockpit_done()
        : m.cockpit_depth_hold_here({ depth: desiredDepthPopupStore.draftDepth })}
    </Button>
  </>
);

/** One compact sheet: whether depth is held, the target, and the next action. */
const DepthEditor = (props: { setInput: (input: HTMLInputElement) => void }): JSXElement => (
  <>
    <div class='depth-editor-header'>
      <PopoverTitle class='text-sm font-semibold'>{m.cockpit_depth_hold_title()}</PopoverTitle>
      <span class='depth-editor-state' data-holding={rovStatusStore.depthHold}>
        <span class='overlay-mode-dot' aria-hidden='true' />
        {rovStatusStore.depthHold ? m.cockpit_depth_hold_holding() : m.overlay_mode_off()}
      </span>
    </div>
    <DepthInput setInput={props.setInput} />
    <DepthFeedback />
    <div class='depth-editor-footer'>
      {/* A failed hold is retried by its own button; this retries a live target edit. */}
      <Show when={desiredDepthPopupStore.error !== null && rovStatusStore.depthHold}>
        <Button
          variant='ghost'
          onClick={() => {
            syncDesiredDepthDraft().catch(logError);
          }}
        >
          {m.cockpit_depth_retry()}
        </Button>
      </Show>
      <HoldActions />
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
        <PopoverContent class='depth-adjustment w-60 max-w-[calc(100vw-1.5rem)]'>
          <DepthEditor setInput={props.setInput} />
        </PopoverContent>
      </PopoverPositioner>
    </Portal>
  </Show>
);

type DesiredDepthPopoverProps = {
  children: JSXElement;
  /** Accessible name for the trigger; defaults to the target depth label. */
  label?: string;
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
        openDesiredDepthPopup(undef, anchorId);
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
              aria-label={props.label ?? m.overlay_desired_depth_label()}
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
