import { afterEach, describe, expect, test, vi } from 'vitest';
import { buildUrl, fetchRows, nameSearch, quote, SourceError } from '../../src/lib/socrata';

const source = { host: 'data.example.gov', dataset: 'abcd-1234' };
afterEach(() => vi.unstubAllGlobals());

describe('socrata client', () => {
  test('escapes quotes so user text cannot leave the string', () => {
    expect(quote("x' OR '1'='1")).toBe("'x'' OR ''1''=''1'");
  });
  test('requires every token to match', () => {
    expect(nameSearch(['name', 'street'], ['MOMO', 'MAIN'])).toBe(
      "replace(upper(coalesce(name,'') || ' ' || coalesce(street,'')),'''','') like '%MOMO%' AND " +
        "replace(upper(coalesce(name,'') || ' ' || coalesce(street,'')),'''','') like '%MAIN%'",
    );
  });
  test('builds an encoded query URL', () => {
    const url = new URL(buildUrl(source, { where: "a='b'", limit: 5 }));
    expect(url.origin + url.pathname).toBe('https://data.example.gov/resource/abcd-1234.json');
    expect(url.searchParams.get('$where')).toBe("a='b'");
    expect(url.searchParams.get('$limit')).toBe('5');
  });
  test('returns rows', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('[{"a":"1"}]')));
    expect(await fetchRows(source, {})).toEqual([{ a: '1' }]);
  });
  test('explains rate limits, outages and unexpected bodies', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 429 })));
    await expect(fetchRows(source, {})).rejects.toThrow(/too many requests/i);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    await expect(fetchRows(source, {})).rejects.toBeInstanceOf(SourceError);
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":true}')));
    await expect(fetchRows(source, {})).rejects.toThrow(/unexpected/i);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    await expect(fetchRows(source, {})).rejects.toThrow(/reach/i);
  });
  test('passes a cancelled request through as an abort', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('stop', 'AbortError'); }));
    await expect(fetchRows(source, {})).rejects.toHaveProperty('name', 'AbortError');
  });
});
