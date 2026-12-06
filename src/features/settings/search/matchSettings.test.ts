import { describe, expect, it } from 'vitest';

import { MatchRank, normalizeSearchText, rankSearchResults, rankSearchText } from './matchSettings';

const text = (
  label: string,
  more: { terms?: string; description?: string; context?: string } = {},
): { label: string; terms: string; description: string; context: string } => ({
  label,
  terms: more.terms ?? '',
  description: more.description ?? '',
  context: more.context ?? '',
});

describe('normalizeSearchText', () => {
  it('folds case, accents and runs of whitespace', () => {
    expect(normalizeSearchText('  Crème  BRÛLÉE ')).toBe(' creme brulee ');
  });
});

describe('rankSearchText', () => {
  it('is case and diacritic insensitive in both directions', () => {
    expect(rankSearchText('BRIGHT', text('Brightness'))).toBe(MatchRank.labelStart);
    expect(rankSearchText('lumiere', text('Lumière'))).toBe(MatchRank.labelStart);
    expect(rankSearchText('lumière', text('Lumiere'))).toBe(MatchRank.labelStart);
  });

  it('needs every word, in any order and across words', () => {
    expect(rankSearchText('voltage battery', text('Battery Minimum Voltage'))).toBe(
      MatchRank.labelWords,
    );
    expect(rankSearchText('battery current', text('Battery Minimum Voltage'))).toBeNull();
  });

  it('ranks label prefix, then word starts, then substrings, then terms, then descriptions', () => {
    expect(rankSearchText('frame', text('Frame rate'))).toBe(MatchRank.labelStart);
    expect(rankSearchText('rate', text('Frame rate'))).toBe(MatchRank.labelWords);
    expect(rankSearchText('ame', text('Frame rate'))).toBe(MatchRank.label);
    expect(rankSearchText('rpm', text('Thruster pin setup', { terms: 'Pin RPM Signal' }))).toBe(
      MatchRank.terms,
    );
    expect(
      rankSearchText('bandwidth', text('Resolution', { description: 'Uses more bandwidth.' })),
    ).toBe(MatchRank.description);
  });

  it('lets a word match where the setting lives, but not only there', () => {
    const brightness = text('Brightness', { context: 'Camera › Image' });
    expect(rankSearchText('camera bright', brightness)).toBe(MatchRank.terms);
    expect(rankSearchText('camera', brightness)).toBeNull();
  });

  it('matches nothing for a blank query', () => {
    expect(rankSearchText('   ', text('Brightness'))).toBeNull();
  });
});

describe('rankSearchResults', () => {
  it('orders by rank and keeps the given order within a rank', () => {
    const items = [
      text('Show labels', { description: 'Show the class name and confidence.' }),
      text('Detection labels'),
      text('Labels'),
      text('Label size'),
    ];
    expect(rankSearchResults('label', items, (item) => item).map(({ item }) => item.label)).toEqual(
      ['Labels', 'Label size', 'Show labels', 'Detection labels'],
    );
  });
});
