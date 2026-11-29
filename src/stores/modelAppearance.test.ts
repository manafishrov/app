import { describe, expect, it } from 'vitest';

import {
  createDefaultModelAppearance,
  FILAMENT_COLORS,
  isTranslucent,
  resolveModelAppearance,
  setModelPartAppearance,
  TRANSLUCENT_COLOR,
} from './modelAppearance';

describe('model appearance stored on the ROV', () => {
  it('uses the defaults when nothing is saved', () => {
    expect(resolveModelAppearance(null)).toEqual(createDefaultModelAppearance());
    expect(resolveModelAppearance('not an appearance')).toEqual(createDefaultModelAppearance());
  });

  it('keeps each valid part and replaces unreadable ones with their default', () => {
    const resolved = resolveModelAppearance({
      parts: {
        body: { color: '#C12E1F', material: 'petg' },
        accents: { color: 'red', material: 'pla' },
        propellers: { color: '#000000', material: 'wood' },
      },
    });
    const defaults = createDefaultModelAppearance();
    expect(resolved.parts.body).toEqual({ color: '#C12E1F', material: 'petg' });
    expect(resolved.parts.accents).toEqual(defaults.parts.accents);
    expect(resolved.parts.propellers).toEqual(defaults.parts.propellers);
    expect(resolved.parts.thrusterHolders).toEqual(defaults.parts.thrusterHolders);
  });

  it('changes one part without touching the others', () => {
    const before = createDefaultModelAppearance();
    const after = setModelPartAppearance(before, 'propellers', { material: 'pla' });
    expect(after.parts.propellers).toEqual({ color: '#0056B8', material: 'pla' });
    expect(after.parts.body).toBe(before.parts.body);
    expect(before.parts.propellers.material).toBe('resin');
  });
});

describe('translucent filament', () => {
  it('is one of the colours a part can have', () => {
    const resolved = resolveModelAppearance({
      parts: { accents: { color: TRANSLUCENT_COLOR, material: 'petg' } },
    });
    expect(resolved.parts.accents).toEqual({ color: TRANSLUCENT_COLOR, material: 'petg' });
    expect(FILAMENT_COLORS.filter((color) => isTranslucent(color.value))).toHaveLength(1);
  });
});
