import type { Component } from 'solid-js';

import * as m from '@/paraglide/messages';

import { normaliseHex } from './color';

const [undef] = [] as undefined[];

type ThemeColorFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

/** A round swatch that opens the system colour picker. */
const ColorSwatch: Component<ThemeColorFieldProps> = (props) => (
  <label
    class='relative size-6 shrink-0 cursor-pointer overflow-hidden rounded-full border border-foreground/30 shadow-sm transition-transform focus-within:ring-2 focus-within:ring-ring hover:scale-105'
    style={{ background: props.value }}
  >
    <input
      type='color'
      class='absolute inset-0 size-full cursor-pointer opacity-0'
      aria-label={m.theme_color_pick({ name: props.label })}
      value={props.value}
      onInput={(event) => {
        props.onChange(event.currentTarget.value.toLowerCase());
      }}
    />
  </label>
);

/** The colour as text. Typing only takes effect once it is a complete hex colour. */
const HexInput: Component<ThemeColorFieldProps> = (props) => {
  const [text, setText] = createSignal(props.value);
  createEffect(
    on(
      () => props.value,
      (value) => {
        // Keep what is being typed when it already means the same colour.
        if (normaliseHex(text()) !== value) {
          setText(value);
        }
      },
    ),
  );
  return (
    <input
      type='text'
      class='h-8 w-24 shrink-0 rounded-lg border border-border bg-background px-2.5 font-mono text-xs uppercase outline-none focus:border-ring'
      aria-label={m.theme_color_hex({ name: props.label })}
      spellcheck={false}
      autocomplete='off'
      value={text()}
      onInput={(event) => {
        setText(event.currentTarget.value);
        const hex = normaliseHex(event.currentTarget.value);
        if (hex !== undef) {
          props.onChange(hex);
        }
      }}
      onBlur={() => {
        setText(props.value);
      }}
    />
  );
};

/** One colour of a theme: its name, a picker and its hex code. */
export const ThemeColorField: Component<ThemeColorFieldProps> = (props) => (
  <div class='flex min-h-9 items-center gap-2'>
    <span class='min-w-0 flex-1 truncate text-sm text-muted-foreground'>{props.label}</span>
    <ColorSwatch {...props} />
    <HexInput {...props} />
  </div>
);
