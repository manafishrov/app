import type { Component, JSX } from 'solid-js';

import type { ThemeColors } from './roles';

/** A theme at a glance: its background, a surface on it and its accent. */
const swatchStyle = (colors: ThemeColors): JSX.CSSProperties => ({
  background: [
    `radial-gradient(circle at 70% 72%, ${colors.primary} 0 30%, transparent 31%)`,
    `radial-gradient(circle at 32% 34%, ${colors.card} 0 24%, transparent 25%)`,
    colors.background,
  ].join(', '),
  'border-color': colors.border,
});

export const ThemeSwatch: Component<{ colors: ThemeColors; class?: string }> = (props) => (
  <span
    aria-hidden='true'
    class={`block rounded-full border ${props.class ?? 'size-12'}`}
    style={swatchStyle(props.colors)}
  />
);
