import { describe, expect, it, vi } from 'vitest';

import { deriveThemeColors, STANDARD_COLORS } from './palette';
import {
  isSafeThemeCss,
  parseThemeFile,
  serializeThemeFile,
  themeAppearances,
  themeIdFromName,
  THEME_NAME_MAX_LENGTH,
  type ThemeDefinition,
} from './themes';

vi.mock('@/lib/log', () => ({ logError: vi.fn() }));

const parse = (file: unknown): ThemeDefinition => parseThemeFile(file);

describe('theme files', () => {
  it('round-trips a theme with both palettes and CSS', () => {
    const theme: ThemeDefinition = {
      id: 'night-dive',
      label: 'Night Dive',
      colors: {
        light: deriveThemeColors('#f1f5f8', '#1f6f9c'),
        dark: deriveThemeColors('#101b24', '#6cb8e6'),
      },
      css: '.cockpit { letter-spacing: 0.01em; }',
    };
    const file: unknown = JSON.parse(serializeThemeFile(theme));
    expect(parse(file)).toEqual(theme);
  });

  it('keeps a theme that only has one appearance to that appearance', () => {
    const theme = parse({ version: 1, name: 'Dusk', dark: { background: '#101010' } });
    expect(themeAppearances(theme)).toEqual(['dark']);
  });

  it('derives the colours a file leaves out from its background and accent', () => {
    const theme = parse({
      version: 1,
      name: 'Two colours',
      dark: { background: '#101b24', primary: '#6cb8e6', ring: '#ff0000' },
    });
    expect(theme.colors.dark).toEqual({
      ...deriveThemeColors('#101b24', '#6cb8e6'),
      ring: '#ff0000',
    });
  });

  it('falls back to the standard palette when a file has no seed colours', () => {
    const theme = parse({ version: 1, name: 'Just a ring', light: { ring: '#FF0000' } });
    expect(theme.colors.light).toEqual({ ...STANDARD_COLORS.light, ring: '#ff0000' });
  });
});

describe('theme files that cannot be used', () => {
  it.each([
    ['a non-object', []],
    ['another version', { version: 2, name: 'Later', dark: {} }],
    ['no name', { version: 1, dark: {} }],
    [
      'a name that is too long',
      { version: 1, name: 'x'.repeat(THEME_NAME_MAX_LENGTH + 1), dark: {} },
    ],
    ['a built-in name', { version: 1, name: 'Manafish', dark: {} }],
    ['no palette', { version: 1, name: 'Empty' }],
    ['a colour that is not hex', { version: 1, name: 'Bad', dark: { background: 'red' } }],
    ['CSS that loads a file', { version: 1, name: 'Loader', dark: {}, css: '@import "x.css";' }],
  ])('rejects %s', (_name, file) => {
    expect(() => parse(file)).toThrow();
  });

  it('ignores keys it does not know, so newer files still open', () => {
    const theme = parse({ version: 1, name: 'Future', dark: { glow: '#ffffff' } });
    expect(theme.colors.dark).toEqual(STANDARD_COLORS.dark);
  });
});

describe('theme ids and CSS', () => {
  it('builds a file-safe id from a name', () => {
    expect(themeIdFromName('  Night Dive #2! ')).toBe('night-dive-2');
    expect(themeIdFromName('!!!')).toBe('');
  });

  it('only allows CSS that loads nothing', () => {
    expect(isSafeThemeCss('.a { background: url(data:image/png;base64,AAAA); }')).toBe(true);
    expect(isSafeThemeCss('.a { fill: url(#gradient); }')).toBe(true);
    expect(isSafeThemeCss('.a { background: url("https://example.com/a.png"); }')).toBe(false);
    expect(isSafeThemeCss('@IMPORT url(x.css);')).toBe(false);
  });
});
