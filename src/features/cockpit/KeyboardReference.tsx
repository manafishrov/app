import type { Component } from 'solid-js';

import { Button, buttonVariants } from '@manafishrov/ui/button';
import {
  Dialog,
  DialogContent,
  DialogPositioner,
  DialogTitle,
  DialogTrigger,
  DialogOverlay,
  DialogCloseTrigger,
} from '@manafishrov/ui/dialog';
import { Link } from '@tanstack/solid-router';
import { Portal } from 'solid-js/web';

import { BINDING_SECTIONS } from '@/features/settings/input/keyboardBindings';
import { formatKeyboardKeyLabel } from '@/input/bindings';
import * as m from '@/paraglide/messages';
import { configStore, type KeyboardInput } from '@/stores/config';
import { setIsInputSuppressed } from '@/stores/inputState';

const keyLabel = (value: KeyboardInput | null): string =>
  value ? formatKeyboardKeyLabel(value.key) : m.binding_input_unbound();

const BindingList: Component = () => (
  <div class='grid gap-5 p-4 sm:grid-cols-2 lg:grid-cols-3'>
    <For each={BINDING_SECTIONS}>
      {(section) => (
        <section>
          <h3 class='mb-2 text-xs font-semibold text-muted-foreground'>{section.title()}</h3>
          <dl class='space-y-2'>
            <For each={section.fields}>
              {(field) => (
                <div class='flex items-baseline justify-between gap-3 text-xs'>
                  <dt>{field.label()}</dt>
                  <dd>
                    <kbd class='rounded border border-border bg-muted px-1.5 py-0.5 font-mono whitespace-nowrap'>
                      {keyLabel(configStore.keyboard[field.key])}
                    </kbd>
                  </dd>
                </div>
              )}
            </For>
          </dl>
        </section>
      )}
    </For>
  </div>
);

const ReferencePanel: Component<{ close: () => void }> = (props) => (
  <Portal>
    <DialogOverlay />
    <DialogPositioner class='keyboard-reference-positioner'>
      <DialogContent class='keyboard-reference flex max-h-[calc(100dvh-1.5rem)] w-[min(60rem,calc(100vw-1.5rem))] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-none'>
        <div class='flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3'>
          <DialogTitle class='pr-0 text-sm'>{m.keyboard_page_title()}</DialogTitle>
          <div class='flex items-center gap-2'>
            <Link
              to='/settings/keyboard'
              class={buttonVariants({ variant: 'outline' })}
              onClick={props.close}
            >
              {m.common_settings()}
            </Link>
            <DialogCloseTrigger
              asChild={(close) => (
                <Button {...close()} variant='outline' class='min-h-11'>
                  {m.cockpit_done()}
                </Button>
              )}
            />
          </div>
        </div>
        <div class='min-h-0 overflow-y-auto'>
          <BindingList />
        </div>
      </DialogContent>
    </DialogPositioner>
  </Portal>
);

export const KeyboardReference: Component = () => {
  const [open, setOpen] = createSignal(false);
  createEffect(() => {
    if (open()) {
      setIsInputSuppressed(true);
      onCleanup(() => {
        setIsInputSuppressed(false);
      });
    }
  });
  return (
    <Dialog
      open={open()}
      onOpenChange={(details) => {
        setOpen(details.open);
      }}
    >
      <DialogTrigger
        asChild={(trigger) => (
          <Button {...trigger()} variant='ghost'>
            {m.keyboard_page_title()}
          </Button>
        )}
      />
      <Show when={open()}>
        <ReferencePanel
          close={() => {
            setOpen(false);
          }}
        />
      </Show>
    </Dialog>
  );
};
