import type { Component } from 'solid-js';

import * as m from '@/paraglide/messages';

/*
 * While a binding is being captured every key is taken, including Tab, so say
 * how to back out. The region stays mounted so screen readers announce the
 * hint when capture starts.
 */
export const CaptureHint: Component<{ recording: boolean }> = (props) => (
  <p role='status' class='min-w-0 text-xs text-muted-foreground'>
    <Show when={props.recording}>{m.binding_input_escape_hint()}</Show>
  </p>
);
