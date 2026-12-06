/** Text one search result is matched on, read in the current locale. */
export type SearchText = {
  label: string;
  /** Other words the result shows or is known by, such as table columns. */
  terms: string;
  description: string;
  /** Where the result lives, such as its page and group. Matches only with the result's own text. */
  context: string;
};

/**
 * How well a result matches, best first: the label starts with the query, every
 * word starts a label word, every word is in the label, every word is in the
 * label, terms or context, and last, the description is needed.
 */
export const MatchRank = {
  labelStart: 0,
  labelWords: 1,
  label: 2,
  terms: 3,
  description: 4,
} as const;
export type Rank = (typeof MatchRank)[keyof typeof MatchRank];

/** Folds case and accents so "kontrast" finds "Kontrast" and "e" finds "é". */
export const normalizeSearchText = (text: string): string =>
  text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLocaleLowerCase().replaceAll(/\s+/g, ' ');

export const searchWords = (query: string): string[] =>
  normalizeSearchText(query).split(' ').filter(Boolean);

const startsAWord = (text: string, word: string): boolean =>
  text.split(/[^\p{L}\p{N}]+/u).some((part) => part.startsWith(word));

const normalize = (text: SearchText): SearchText => ({
  label: normalizeSearchText(text.label),
  terms: normalizeSearchText(text.terms),
  description: normalizeSearchText(text.description),
  context: normalizeSearchText(text.context),
});

const rankLabel = (words: string[], label: string): Rank | null => {
  if (label.startsWith(words.join(' '))) {
    return MatchRank.labelStart;
  }
  if (words.every((word) => startsAWord(label, word))) {
    return MatchRank.labelWords;
  }
  return words.every((word) => label.includes(word)) ? MatchRank.label : null;
};

const rankWords = (words: string[], text: SearchText): Rank | null => {
  const inTerms = (word: string): boolean =>
    text.label.includes(word) || text.terms.includes(word) || text.context.includes(word);
  const labelRank = rankLabel(words, text.label);
  if (labelRank !== null) {
    return labelRank;
  }
  if (words.every((word) => inTerms(word))) {
    return MatchRank.terms;
  }
  return words.every((word) => inTerms(word) || text.description.includes(word))
    ? MatchRank.description
    : null;
};

/**
 * Ranks a result for the query, or returns null when it does not match. Every
 * word must match, and at least one must match the result's own text rather
 * than only where it lives.
 */
export const rankSearchText = (query: string, text: SearchText): Rank | null => {
  const words = searchWords(query);
  const normalized = normalize(text);
  const ownText = (word: string): boolean =>
    normalized.label.includes(word) ||
    normalized.terms.includes(word) ||
    normalized.description.includes(word);
  return words.some((word) => ownText(word)) ? rankWords(words, normalized) : null;
};

/** Keeps the matching items, best rank first; equal ranks keep their given order. */
export const rankSearchResults = <Item>(
  query: string,
  items: readonly Item[],
  text: (item: Item) => SearchText,
): { item: Item; rank: Rank }[] =>
  items
    .flatMap((item) => {
      const rank = rankSearchText(query, text(item));
      return rank === null ? [] : [{ item, rank }];
    })
    // ES2022 WebViews lack toSorted; flatMap returns a new array. The sort is stable.
    // eslint-disable-next-line unicorn/no-array-sort
    .sort((first, second) => first.rank - second.rank);
