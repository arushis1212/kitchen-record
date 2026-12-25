import { describe, expect, test } from 'vitest';
import { collapse, searchTokens, sentenceCase, streetKey, titleCase } from '../../src/lib/text';
import { daysBetween, formatDate, isIsoDate, toIsoDate } from '../../src/lib/dates';

describe('text helpers', () => {
  test('splits a query into upper-case tokens without apostrophes', () => {
    expect(searchTokens("  Tara's momo, 5th ")).toEqual(['TARAS', 'MOMO', '5TH']);
  });
  test('drops characters that act as wildcards in a LIKE query', () => {
    expect(searchTokens('100%_real')).toEqual(['100', 'REAL']);
  });
  test('keeps accented letters and ampersands usable', () => {
    expect(searchTokens('café & bar')).toEqual(['CAFÉ', 'BAR']);
  });
  test('limits the number of tokens sent to a city', () => {
    expect(searchTokens('a b c d e f g h i j').length).toBe(6);
  });
  test('turns shouted names into title case and keeps possessives', () => {
    expect(titleCase("TARA'S MOMO HOUSE")).toBe("Tara's Momo House");
    expect(titleCase('12 5TH AVE NE')).toBe('12 5th Ave NE');
    expect(titleCase('Already Mixed')).toBe('Already Mixed');
  });
  test('turns shouted sentences into sentence case', () => {
    expect(sentenceCase('NO SOAP. SINK BLOCKED.')).toBe('No soap. Sink blocked.');
    expect(sentenceCase('Mice seen.')).toBe('Mice seen.');
  });
  test('collapses spacing and punctuation for comparing names', () => {
    expect(collapse("Tara's  Momo & Tea")).toBe('TARASMOMOANDTEA');
    expect(collapse('TARAS MOMO AND TEA')).toBe('TARASMOMOANDTEA');
  });
  test('reduces an address to house number and street name', () => {
    expect(streetKey('198   GUAVA ST')).toBe('198 GUAVA');
    expect(streetKey('198 Guava Street #2')).toBe('198 GUAVA');
    expect(streetKey('12 W 9TH ST')).toBe('12 W 9TH');
    expect(streetKey('Pier 9')).toBeNull();
  });
});

describe('dates', () => {
  test('reads the calendar day from an API timestamp without shifting time zone', () => {
    expect(toIsoDate('2026-01-02T00:00:00.000')).toBe('2026-01-02');
    expect(toIsoDate(undefined)).toBeNull();
    expect(toIsoDate('nonsense')).toBeNull();
  });
  test('formats and counts days', () => {
    expect(formatDate('2026-01-02')).toBe('Jan 2, 2026');
    expect(daysBetween('2026-02-27', '2026-03-02')).toBe(3);
  });
  test('rejects impossible dates', () => {
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('2026-02-28')).toBe(true);
  });
});
