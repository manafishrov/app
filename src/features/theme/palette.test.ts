/* oxlint-disable no-magic-numbers -- contrast targets and colour fixtures */
import { describe, expect, it, vi } from 'vitest';

import { contrastRatio, hexToOklch, normaliseHex, oklchToHex } from './color';
import { applyFamilyColor, deriveThemeColors, isDerivedPalette, STANDARD_COLORS } from './palette';
import { THEME_FAMILY_GROUPS, THEME_ROLES } from './roles';
import { BUILT_IN_THEMES } from './themes';

vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

const SEEDS: [name: string, canvas: string, accent: string][] = [
  ['a light blue theme', '#f1f5f8', '#1f6f9c'],
  ['a dark blue theme', '#101b24', '#6cb8e6'],
  ['pure white with a grey accent', '#ffffff', '#555555'],
  ['pure black with a vivid accent', '#000000', '#ff3b7f'],
];

describe('colour conversion', () => {
  it('round-trips sRGB colours through OKLCH', () => {
    for (const hex of ['#000000', '#ffffff', '#1f6f9c', '#f28c7e', '#5fcf8e']) {
      expect(oklchToHex(hexToOklch(hex))).toBe(hex);
    }
  });

  it('accepts short and upper-case hex and rejects everything else', () => {
    expect(normaliseHex('#ABC')).toBe('#aabbcc');
    expect(normaliseHex(' #1F6F9C ')).toBe('#1f6f9c');
    expect(normaliseHex('1f6f9c')).toBeUndefined();
    expect(normaliseHex('#12345')).toBeUndefined();
  });

  it('keeps out-of-gamut colours on their hue instead of clipping channels', () => {
    const vivid = hexToOklch(oklchToHex({ lightness: 0.7, chroma: 0.4, hue: 150 }));
    expect(Math.abs(vivid.hue - 150)).toBeLessThan(3);
  });
});

describe('derived palettes', () => {
  it.each(SEEDS)('keeps text readable for %s', (_name, canvas, accent) => {
    const colors = deriveThemeColors(canvas, accent);
    expect(contrastRatio(colors.foreground, colors.background)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(colors.foreground, colors.card)).toBeGreaterThanOrEqual(7);
    expect(contrastRatio(colors.mutedForeground, colors.background)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.mutedForeground, colors.muted)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.primaryForeground, colors.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.secondaryForeground, colors.secondary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.accentForeground, colors.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.sidebarForeground, colors.sidebar)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(SEEDS)('keeps input borders and focus rings visible for %s', (_name, canvas, accent) => {
    const colors = deriveThemeColors(canvas, accent);
    expect(contrastRatio(colors.input, colors.background)).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(colors.ring, colors.background)).toBeGreaterThanOrEqual(3);
  });

  it('falls back to the strongest text there is when a background cannot reach the target', () => {
    // Mid-grey tops out near 4.7:1 against black, so the text goes all the way there.
    const colors = deriveThemeColors('#777777', '#ffd400');
    expect(colors.foreground).toBe('#000000');
    expect(contrastRatio(colors.foreground, colors.background)).toBeGreaterThanOrEqual(4.5);
  });

  it('uses the two seeds as the background and the primary action colour', () => {
    const colors = deriveThemeColors('#101b24', '#6cb8e6');
    expect(colors.background).toBe('#101b24');
    expect(colors.primary).toBe('#6cb8e6');
  });
});

describe('cockpit colours', () => {
  it('carries a theme into the cockpit: its background, surfaces and text', () => {
    for (const [, canvas, accent] of SEEDS) {
      const colors = deriveThemeColors(canvas, accent);
      expect(colors.instrumentBackground).toBe(colors.background);
      expect(colors.instrument).toBe(colors.card);
      expect(colors.instrumentForeground).toBe(colors.foreground);
      expect(contrastRatio(colors.instrumentForeground, colors.instrument)).toBeGreaterThanOrEqual(
        7,
      );
      expect(contrastRatio(colors.instrumentMuted, colors.instrument)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('takes the status lamps from the theme and keeps them visible on the panel', () => {
    for (const theme of BUILT_IN_THEMES.filter((candidate) => candidate.id !== 'manafish')) {
      for (const colors of Object.values(theme.colors)) {
        for (const role of [
          'instrumentActive',
          'instrumentWarning',
          'instrumentCritical',
        ] as const) {
          expect(contrastRatio(colors[role], colors.instrument)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });
});

describe('cockpit colours of shipped themes', () => {
  it.each(BUILT_IN_THEMES)('keeps $label readable in the cockpit', (theme) => {
    for (const colors of Object.values(theme.colors)) {
      expect(contrastRatio(colors.instrumentForeground, colors.instrument)).toBeGreaterThanOrEqual(
        7,
      );
      expect(contrastRatio(colors.instrumentMuted, colors.instrument)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(['light', 'dark'] as const)('keeps %s instruments readable on their panels', (mode) => {
    const colors = STANDARD_COLORS[mode];
    for (const role of ['instrumentForeground', 'instrumentMuted'] as const) {
      expect(contrastRatio(colors[role], colors.instrument)).toBeGreaterThanOrEqual(4.5);
    }
    for (const role of ['instrumentActive', 'instrumentWarning', 'instrumentCritical'] as const) {
      expect(contrastRatio(colors[role], colors.instrument)).toBeGreaterThanOrEqual(3);
    }
  });

  it('recognises a palette that is exactly what its two colours derive', () => {
    expect(isDerivedPalette(deriveThemeColors('#101b24', '#6cb8e6'))).toBe(true);
    expect(isDerivedPalette(STANDARD_COLORS.dark)).toBe(false);
  });

  it('gives every built-in theme a complete light and dark palette', () => {
    for (const theme of BUILT_IN_THEMES) {
      for (const appearance of ['light', 'dark'] as const) {
        const colors = theme.colors[appearance];
        expect(new Set(Object.keys(colors ?? {}))).toEqual(new Set(THEME_ROLES));
      }
    }
  });
});

describe('colour families', () => {
  const families = THEME_FAMILY_GROUPS.flatMap((group) => group.families);

  it('lets every colour be reached from exactly one family', () => {
    const covered = families.flatMap((family) => [
      family.role,
      ...(family.surfaces ?? []),
      ...(family.foregrounds ?? []),
    ]);
    expect(covered).toHaveLength(THEME_ROLES.length);
    expect(new Set(covered)).toEqual(new Set(THEME_ROLES));
  });

  it('sets matching surfaces and picks readable text for a new family colour', () => {
    const subtle = families.find((family) => family.id === 'subtle-surface');
    if (!subtle) {
      throw new Error('Subtle surface family missing');
    }
    const colors = applyFamilyColor(STANDARD_COLORS.light, subtle, '#102030');
    expect(colors.secondary).toBe('#102030');
    expect(colors.muted).toBe('#102030');
    expect(contrastRatio(colors.secondaryForeground, '#102030')).toBeGreaterThanOrEqual(7);
    expect(colors.background).toBe(STANDARD_COLORS.light.background);
  });
});
