const MAX_TOKENS = 6;
const KEEP_UPPER = new Set(['NE', 'NW', 'SE', 'SW', 'N', 'S', 'E', 'W', 'LLC', 'BBQ', 'NYC', 'NY', 'USA', 'II', 'III', 'IV', 'TX', 'DBA']);
const STREET_TYPES = new Set([
  'ST', 'STREET', 'AVE', 'AV', 'AVENUE', 'RD', 'ROAD', 'BLVD', 'BOULEVARD', 'DR', 'DRIVE', 'LN', 'LANE', 'PL', 'PLACE',
  'CT', 'COURT', 'WAY', 'PKWY', 'PARKWAY', 'HWY', 'HIGHWAY', 'TER', 'TERRACE', 'SQ', 'SQUARE', 'PLZ', 'PLAZA', 'CIR',
]);

const isShouted = (text: string): boolean => /\p{Lu}/u.test(text) && !/\p{Ll}/u.test(text);

export const squash = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** Words to look for. Apostrophes vanish and LIKE wildcards never get through. */
export function searchTokens(query: string): string[] {
  return query
    .replace(/['’`]/g, '')
    .toUpperCase()
    .split(/[^\p{L}\p{N}-]+/u)
    .filter((token) => /[\p{L}\p{N}]/u.test(token))
    .slice(0, MAX_TOKENS);
}

function titleWord(word: string): string {
  if (KEEP_UPPER.has(word)) return word;
  return word
    .toLowerCase()
    .replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase())
    .replace(/^(\p{L}['’])(\p{L})(?=\p{L})/u, (_, start: string, letter: string) => start + letter.toUpperCase());
}

export function titleCase(text: string): string {
  const clean = squash(text);
  return isShouted(clean) ? clean.split(' ').map(titleWord).join(' ') : clean;
}

export function sentenceCase(text: string): string {
  const clean = squash(text);
  if (!isShouted(clean)) return clean;
  return clean.toLowerCase().replace(/(^|[.!?]\s+)(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());
}

/** Comparable form of a name: no spacing, punctuation or case. */
export const collapse = (text: string): string =>
  text.toUpperCase().replace(/&/g, 'AND').replace(/[^\p{L}\p{N}]/gu, '');

/** "198 Guava Street #2" becomes "198 GUAVA". Null without a house number. */
export function streetKey(address: string): string | null {
  const match = /^(\d[\w-]*)\s+(.+)$/.exec(squash(address.toUpperCase().replace(/['’]/g, '').replace(/[#,].*$/, '')));
  if (!match) return null;
  const words = match[2]!.split(' ');
  const end = words.findIndex((word, index) => index > 0 && STREET_TYPES.has(word.replace('.', '')));
  return [match[1]!, ...words.slice(0, end === -1 ? 3 : end)].join(' ');
}
