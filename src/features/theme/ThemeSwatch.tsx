import type { Component, JSX } from 'solid-js';

import type { ThemeAppearance, ThemeColors } from './roles';

/** Where the two glows sit, mirrored between light and dark so a pair reads as one. */
const GLOWS = {
  light: { base: '#ffffff', accent: '72% 22%', ring: '18% 82%', accentMiddle: 72 },
  dark: { base: '#09090b', accent: '28% 78%', ring: '82% 18%', accentMiddle: 62 },
} as const;

const EDGE_SHADOWS = {
  light: 'inset 0 0 0 1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.08)',
  dark: 'inset 0 0 0 1px rgb(255 255 255 / 0.14), 0 1px 2px rgb(0 0 0 / 0.18)',
} as const;

/** The background washed with a soft glow of the accent and a fainter one of the focus colour. */
const glowStyle = (colors: ThemeColors, appearance: ThemeAppearance): JSX.CSSProperties => {
  const glow = GLOWS[appearance];
  return {
    'background-color': `color-mix(in oklab, ${colors.background} 80%, ${glow.base})`,
    'background-image': [
      `radial-gradient(circle at ${glow.accent} in oklab, ${colors.primary} 0%, color-mix(in oklab, ${colors.primary} ${glow.accentMiddle}%, transparent) 28%, transparent 58%)`,
      `radial-gradient(circle at ${glow.ring} in oklab, color-mix(in oklab, ${colors.ring} 45%, transparent) 0%, transparent 55%)`,
    ].join(', '),
    filter: 'blur(3px)',
    transform: 'scale(1.1)',
  };
};

/** A theme at a glance: a disc of its background, glowing with its accent. */
export const ThemeSwatch: Component<{ colors: ThemeColors; appearance: ThemeAppearance }> = (
  props,
) => (
  <span
    aria-hidden='true'
    class='relative block size-14 shrink-0 overflow-hidden rounded-full border-2 border-background'
    style={{ 'box-shadow': EDGE_SHADOWS[props.appearance] }}
  >
    <span class='absolute inset-0 rounded-full' style={glowStyle(props.colors, props.appearance)} />
  </span>
);
