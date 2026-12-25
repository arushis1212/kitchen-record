import { afterEach, describe, expect, test, vi } from 'vitest';
import { aroundVisit } from '../../src/lib/history';
import { isSamePlace, parseSf, sf } from '../../src/lib/cities/sf';
import { parseKing } from '../../src/lib/cities/king';
import { nyc } from '../../src/lib/cities/nyc';
import { addressSearch } from '../../src/lib/socrata';
import { streetKey } from '../../src/lib/text';
import { homeView } from '../../src/ui/home';
import { placeView } from '../../src/ui/place';
import { summaryText } from '../../src/ui/place';
import type { Inspection, Outcome, Place } from '../../src/lib/types';
import { answer } from '../fake-city';

const at = (date: string, outcome: Outcome, label: string = outcome): Inspection => ({ id: date + outcome, date, type: 'Routine', outcome, label, violations: [] });
const place = (name: string, address = '9 Fake St'): Place => ({ cityId: 'sf', id: '1', name, otherNames: [], address, inspections: [] });
const signal = (): AbortSignal => new AbortController().signal;
afterEach(() => vi.unstubAllGlobals());

describe('conflicting results on one day', () => {
  const row = (facility_rating_status: string) => ({ permit_number: '5', dba: 'X', inspection_date: '2024-12-10T00:00:00.000', inspection_type: 'Reinspection', facility_rating_status });
  test('a closure is never hidden behind a pass, whatever the row order', () => {
    for (const rows of [[row('Pass'), row('Closure')], [row('Closure'), row('Pass')]]) {
      expect(parseSf(rows)[0]!.inspections[0]).toMatchObject({ outcome: 'closed', label: 'Closure, also recorded as Pass' });
    }
  });
  test('King County: any row marked closed closes the visit', () => {
    const king = (inspection_closed_business: string) => ({ business_id: '1', inspection_serial_num: 's', inspection_date: '2026-01-01', inspection_result: 'Unsatisfactory', inspection_closed_business });
    expect(parseKing([king('No'), king('Yes')])[0]!.inspections[0]!.outcome).toBe('closed');
  });
  test('the next inspection after a meal reports a closure from that day', () => {
    expect(aroundVisit([at('2026-05-10', 'closed'), at('2026-05-10', 'good')], '2026-05-01').sentence).toBe('9 days after you ate here, inspectors closed it.');
    expect(aroundVisit([at('2026-05-10', 'closed'), at('2026-05-10', 'reopened'), at('2026-06-01', 'good')], '2026-05-01').after?.date).toBe('2026-05-10');
  });
});

describe('joining older San Francisco records', () => {
  test('a longer name at the same address is a different business', () => {
    expect(isSamePlace(place("Macy's Starbucks"), "MACY'S", '9 FAKE ST')).toBe(false);
    expect(isSamePlace(place('Momo Bay LLC'), 'MOMO BAY RESTAURANT', '9 FAKE ST')).toBe(true);
  });
  test('street names match with and without an apostrophe', () => {
    expect(streetKey("170 O'Farrell St")).toBe(streetKey('170 OFARRELL ST'));
    expect(addressSearch(['address'], '170 OFARRELL')).toBe("replace(upper(coalesce(address,'')),'''','') like '170%OFARRELL%'");
  });
  test('two current permits with one name share nothing, and the page says why', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const rows = url.includes('tvy3-wexg')
        ? [{ permit_number: '1', dba: 'MOMO BAY', street_address_clean: '9 FAKE ST' }, { permit_number: '2', dba: 'MOMO BAY', street_address_clean: '9 FAKE ST' }]
        : [{ inspection_id: 'a', name: 'MOMO BAY', address: '9 FAKE ST', date: '2022-01-01', facility_status: 'CLOSURE' }];
      return Response.json(rows);
    }));
    const found = await sf.earlier!(place('Momo Bay'), signal());
    expect(found.inspections).toEqual([]);
    expect(found.note).toMatch(/more than one current permit/i);
  });
});

describe('claims the data cannot support', () => {
  test('never says there were no closures', () => {
    expect(summaryText([at('2026-01-01', 'good')])).toBe('1 inspection on record since Jan 1, 2026.');
  });
  test('speaks of rated inspections when unrated visits are skipped', () => {
    const list = [at('2026-06-01', 'none', 'No entry'), at('2026-03-01', 'good', 'Pass')];
    expect(aroundVisit(list, '2026-07-01').sentence).toBe('The last rated inspection was 122 days before: Pass. No newer rated inspection is on record.');
    expect(aroundVisit(list, '2026-02-01').sentence).toBe('The first rated inspection on record came 28 days after: Pass.');
  });
});

describe('front page closures', () => {
  test('a place that reopened says so', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => Response.json(answer(url))));
    const [closure] = await nyc.recentClosures!(4, signal());
    expect(closure).toMatchObject({ closure: { date: '2026-03-10' }, next: { date: '2026-03-20', outcome: 'reopened' } });
    const page = homeView(signal());
    await vi.waitFor(() => expect(page.querySelector('.ticket')?.textContent).toContain('Reopened Mar 20, 2026'));
  });
  test('names the city that is missing when the others answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('data.sf.gov') ? new Response('', { status: 503 }) : Response.json(answer(url))));
    const page = homeView(signal());
    await vi.waitFor(() => expect(page.querySelector('.ticket')).not.toBeNull());
    expect(page.querySelector('.rail .notice')?.textContent).toMatch(/San Francisco.*down right now/);
  });
});

describe('keyboard and screen reader focus', () => {
  test('failed and missing records move focus to a heading', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    const page = placeView('nyc', '900', null, signal());
    document.body.replaceChildren(page);
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('This record did not load'));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
    const missing = placeView('nyc', '901', null, signal());
    document.body.replaceChildren(missing);
    await vi.waitFor(() => expect(document.activeElement?.textContent).toBe('No record with that number'));
  });
  test('older records arriving late leave open violations open', async () => {
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url.includes('5tti-66ds')) { await gate; return Response.json([{ inspection_id: 'a', name: 'MOMO BAY', address: '9 FAKE ST', date: '2022-01-01', facility_status: 'PASS' }]); }
      if (url.includes('pyih-qa8i') || url.includes('group')) return Response.json([]);
      return Response.json([{ permit_number: '5', dba: 'MOMO BAY', street_address_clean: '9 FAKE ST', inspection_date: '2025-01-01', facility_rating_status: 'Pass', violation_codes: '113977 - No smoking.' }]);
    }));
    const page = placeView('sf', '5', null, signal());
    document.body.replaceChildren(page);
    await vi.waitFor(() => expect(page.querySelector('details.violations')).not.toBeNull());
    page.querySelector<HTMLDetailsElement>('details.violations')!.open = true;
    release!();
    await vi.waitFor(() => expect(page.querySelectorAll('.entry')).toHaveLength(2));
    expect(page.querySelector<HTMLDetailsElement>('details.violations')!.open).toBe(true);
  });
});
