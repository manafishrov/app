import type { Component } from 'solid-js';

import * as m from '@/paraglide/messages';

import { normaliseHex } from './color';

const [undef] = [] as undefined[];

type ThemeColorFieldProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
};

/** A swatch that opens the system colour picker. */
const ColorSwatch: Component<ThemeColorFieldProps> = (props) => (
  <label
    class='relative size-7 cursor-pointer overflow-hidden rounded border border-input focus-within:ring-2 focus-within:ring-ring'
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
      class='h-7 w-20 rounded border border-input bg-transparent px-2 font-mono text-xs'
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
  <div class='flex min-h-8 items-center justify-between gap-2'>
    <span class='min-w-0 truncate text-sm'>{props.label}</span>
    <div class='flex shrink-0 items-center gap-1.5'>
      <ColorSwatch {...props} />
      <HexInput {...props} />
    </div>
  </div>
);
