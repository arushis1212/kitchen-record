import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { chartable, historyChart, niceMax } from '../../src/ui/chart';
import { homeView } from '../../src/ui/home';
import { placeView } from '../../src/ui/place';
import { resultsView } from '../../src/ui/results';
import { parseRoute, placeLink, searchLink } from '../../src/ui/routes';
import { parseNyc } from '../../src/lib/cities/nyc';
import { rank } from '../../src/lib/cities/create';
import { isSamePlace } from '../../src/lib/cities/sf';
import { answer, ROWS } from '../fake-city';

const signal = (): AbortSignal => new AbortController().signal;
const show = (node: HTMLElement): HTMLElement => { document.body.replaceChildren(node); return node; };

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-25T12:00:00') }); vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(answer(url))))); });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('routes', () => {
  test('round-trips searches and places', () => {
    expect(parseRoute(searchLink("tara's & co", 'nyc'))).toEqual({ view: 'search', query: "tara's & co", cityId: 'nyc' });
    expect(parseRoute(placeLink('king', 'PR/1', '2026-03-07'))).toEqual({ view: 'place', cityId: 'king', placeId: 'PR/1', ate: '2026-03-07' });
  });
  test('ignores a bad date and unknown or broken addresses', () => {
    expect(parseRoute('#/place/nyc/1?ate=2026-99-99')).toMatchObject({ ate: null });
    expect(parseRoute('#/nope').view).toBe('missing');
    expect(parseRoute('#/place/nyc/%E0%A4%A').view).toBe('missing');
    expect(parseRoute('').view).toBe('home');
  });
});

describe('ranking and matching', () => {
  test('puts whole-word name matches ahead of partial ones', () => {
    const make = (camis: string, dba: string, day: string) => parseNyc([{ ...ROWS[0]!, camis, dba, inspection_date: `2026-01-${day}T00:00:00.000` }])[0]!;
    const list = [make('1', 'DOMOMO TEA', '20'), make('2', 'BEST MOMO', '02'), make('3', 'MOMO BAR', '01')];
    expect(rank(list, ['MOMO']).map((place) => place.id)).toEqual(['3', '2', '1']);
  });
  test('joins older San Francisco records only for the same name and address', () => {
    const place = { ...parseNyc(ROWS)[0]!, name: 'Momo Bay', address: '9 Fake St' };
    expect(isSamePlace(place, 'MOMO BAY', '9 FAKE STREET')).toBe(true);
    expect(isSamePlace(place, 'OTHER CAFE', '9 FAKE ST')).toBe(false);
    expect(isSamePlace(place, 'MOMO BAY', '11 FAKE ST')).toBe(false);
  });
});

describe('chart', () => {
  const list = parseNyc(ROWS)[0]!.inspections;
  test('rounds the top of the scale', () => expect([niceMax(28), niceMax(61), niceMax(155)]).toEqual([30, 80, 200]));
  test('leaves out visits with nothing to plot', () => {
    expect(chartable([...list, { ...list[0]!, outcome: 'none' }]).length).toBe(3);
    expect(historyChart(list.slice(0, 1), undefined, null, () => undefined)).toBeNull();
  });
  test('reads out each point from the keyboard and opens it', () => {
    const pick = vi.fn();
    const figure = show(historyChart(list, undefined, '2026-03-07', pick)!);
    const canvas = figure.querySelector('svg')!;
    canvas.dispatchEvent(new Event('focus'));
    expect(figure.querySelector('.tip')!.textContent).toContain('Reopened');
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(figure.querySelector('.tip')!.textContent).toContain('Closed, 61 points');
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(pick).toHaveBeenCalledWith(expect.objectContaining({ outcome: 'closed' }));
    expect(canvas.textContent).toContain('You ate here');
  });
});

describe('pages', () => {
  test('home lists the latest closures', async () => {
    const page = show(homeView(signal()));
    await vi.waitFor(() => expect(page.querySelectorAll('.rail .ticket')).toHaveLength(1));
    expect(page.querySelector('.rail .ticket')!.textContent).toContain('Mice');
  });
  test('home says so when the cities cannot be reached, and can retry', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));
    const page = show(homeView(signal()));
    await vi.waitFor(() => expect(page.querySelector('.rail .notice')?.textContent).toMatch(/down right now/));
    vi.stubGlobal('fetch', vi.fn(async (url: string) => new Response(JSON.stringify(answer(url)))));
    page.querySelector<HTMLButtonElement>('.rail .notice button')!.click();
    await vi.waitFor(() => expect(page.querySelector('.rail .ticket')).not.toBeNull());
  });
  test('search shows each city on its own, including empty and failed ones', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.includes('chicago') ? new Response('', { status: 429 }) : new Response(JSON.stringify(answer(url)))));
    const page = show(resultsView('momo', null, signal()));
    await vi.waitFor(() => expect(page.querySelectorAll('.wait')).toHaveLength(0));
    const [nyc, chicago, king] = [...page.querySelectorAll('.city')];
    expect(nyc!.textContent).toContain('Tara\'s Momo');
    expect(chicago!.textContent).toContain('too many requests');
    expect(king!.textContent).toContain('Nothing found here.');
    expect(nyc!.querySelector('.row-warning')!.textContent).toBe('Closed by inspectors on Mar 10, 2026');
  });
  test('place page tells the story of a meal before a closure', async () => {
    const page = show(placeView('nyc', '900', '2026-03-07', signal()));
    await vi.waitFor(() => expect(page.querySelector('.visit-answer')?.textContent).toBe('3 days after you ate here, inspectors closed it.'));
    expect(page.querySelectorAll('.entry')).toHaveLength(3);
    expect(page.querySelector('.summary')!.textContent).toBe('3 inspections on record since Feb 1, 2025, closed by inspectors once.');
    const input = page.querySelector<HTMLInputElement>('#ate')!;
    input.value = '2026-03-10';
    input.dispatchEvent(new Event('change'));
    expect(page.querySelector('.visit-answer')!.textContent).toBe('Inspectors closed it the day you ate here.');
    expect(location.hash).toContain('ate=2026-03-10');
  });
  test('place page opens with what to know before going', async () => {
    const page = show(placeView('nyc', '900', null, signal()));
    await vi.waitFor(() => expect(page.querySelector('.verdict')?.textContent).toBe('Inspectors closed it on Mar 10, 2026 and let it reopen on Mar 20, 2026.'));
    expect(page.querySelector('.hero #ate')).toBeNull();
  });
  test('text from a city never becomes markup', async () => {
    const page = show(placeView('nyc', '900', null, signal()));
    await vi.waitFor(() => expect(page.textContent).toContain('Mice <b>seen</b>'));
    expect(page.querySelector('.violations b')).toBeNull();
  });
  test('explains a missing record and an unknown city', async () => {
    const page = show(placeView('nyc', '901', null, signal()));
    await vi.waitFor(() => expect(page.textContent).toContain('No record with that number'));
    expect(show(placeView('atlantis', '1', null, signal())).textContent).toContain('not covered');
  });
});
