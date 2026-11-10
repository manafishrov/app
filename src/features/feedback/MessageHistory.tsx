import type { Component } from 'solid-js';

import { Button } from '@manafishrov/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverPositioner,
  PopoverTitle,
  PopoverTrigger,
} from '@manafishrov/ui/popover';
import { Portal } from 'solid-js/web';

import * as m from '@/paraglide/messages';
import { getLocale } from '@/paraglide/runtime';

import { feedbackMessages } from './history';

const HistoryEntries: Component = () => (
  <Show when={feedbackMessages().length > 0} fallback={<p class='text-sm'>{m.feedback_empty()}</p>}>
    <ol class='space-y-3'>
      <For each={feedbackMessages()}>
        {(message) => (
          <li class='border-t border-border pt-3 text-sm' data-type={message.type}>
            <time
              class='mb-1 block font-mono text-xs text-muted-foreground'
              dateTime={new Date(message.occurredAt).toISOString()}
            >
              {new Intl.DateTimeFormat(getLocale(), {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }).format(message.occurredAt)}
            </time>
            <p class='font-medium'>{message.title}</p>
            <Show when={message.description}>
              <p class='mt-1 text-muted-foreground'>{message.description}</p>
            </Show>
          </li>
        )}
      </For>
    </ol>
  </Show>
);
const triggerLabel = (details: boolean | undefined, compact: boolean | undefined): string => {
  if (details === true) {
    return m.feedback_details();
  }
  return compact === true ? m.feedback_short() : m.feedback_recent();
};

export const MessageHistory: Component<{ compact?: boolean; details?: boolean }> = (props) => (
  <Popover positioning={{ placement: 'bottom-end', overflowPadding: 12 }}>
    <PopoverTrigger
      asChild={(trigger) => (
        <Button
          {...trigger()}
          variant={props.compact === true ? 'ghost' : 'outline'}
          class='min-h-11 min-w-11'
          title={m.feedback_recent()}
          aria-label={m.feedback_recent()}
        >
          {triggerLabel(props.details, props.compact)}
        </Button>
      )}
    />
    <Portal>
      <PopoverPositioner class='feedback-history-positioner'>
        <PopoverContent class='feedback-history w-80 max-w-[calc(100vw-1.5rem)]'>
          <PopoverTitle class='mb-3 font-semibold'>{m.feedback_recent()}</PopoverTitle>
          <p class='mb-3 text-xs text-muted-foreground'>{m.feedback_history_hint()}</p>
          <HistoryEntries />
        </PopoverContent>
      </PopoverPositioner>
    </Portal>
  </Popover>
);
