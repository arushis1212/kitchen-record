import { afterEach, describe, expect, test, vi } from 'vitest';
import { placeView } from '../../src/ui/place';
import { markShape, OUTCOME_NAMES } from '../../src/ui/outcome';
import { king } from '../../src/lib/cities/king';
import { parseAustin } from '../../src/lib/cities/austin';
import { parseSfOld } from '../../src/lib/cities/sf';
import type { Outcome } from '../../src/lib/types';

const NOW = [{ permit_number: '5', dba: 'MOMO BAY', permit_type: 'H25 - RESTAURANT', street_address_clean: '9   FAKE ST', inspection_date: '2025-02-01T00:00:00.000', facility_rating_status: 'Pass' }];
const MIDDLE = [
  { inspection_id: 'a', name: 'MOMO BAY', address: '9 FAKE ST', date: '2022-01-01T00:00:00.000', facility_status: 'CLOSURE', description: 'Mice', violation_observed: 'Major' },
  { inspection_id: 'z', name: 'OTHER CAFE', address: '9 FAKE ST', date: '2022-01-01T00:00:00.000', facility_status: 'CLOSURE' },
];
const OLD = [{ inspection_id: 'b', business_name: 'Momo Bay', business_address: '9 Fake St', inspection_date: '2017-05-01T00:00:00.000', inspection_score: '96' }];

let isMiddleDown = false;
function sf(address: string): Response {
  const url = new URL(address);
  if (url.pathname.includes('5tti-66ds')) return isMiddleDown ? new Response('', { status: 500 }) : Response.json(MIDDLE);
  if (url.pathname.includes('pyih-qa8i')) return Response.json(OLD);
  return Response.json(url.searchParams.get('$group') ? [] : NOW);
}
afterEach(() => { vi.unstubAllGlobals(); isMiddleDown = false; });

const open = (): HTMLElement => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => sf(url)));
  const page = placeView('sf', '5', null, new AbortController().signal);
  document.body.replaceChildren(page);
  return page;
};

describe('San Francisco history across three datasets', () => {
  test('adds older visits for this restaurant and leaves out its neighbour', async () => {
    const page = open();
    await vi.waitFor(() => expect(page.querySelectorAll('.entry')).toHaveLength(3));
    expect(page.querySelector('.summary')!.textContent).toBe('3 inspections on record since May 1, 2017, closed by inspectors once.');
  });
  test('says when older records could not be loaded, keeps the rest, and can retry', async () => {
    isMiddleDown = true;
    const page = open();
    await vi.waitFor(() => expect(page.querySelector('.extra .notice')?.textContent).toContain('Older records are missing'));
    expect(page.querySelectorAll('.entry')).toHaveLength(1);
    isMiddleDown = false;
    page.querySelector<HTMLButtonElement>('.extra .notice button')!.click();
    await vi.waitFor(() => expect(page.querySelectorAll('.entry')).toHaveLength(3));
  });
  test('old scores use the bands the city used then', () => {
    const at = (inspection_score?: string) => parseSfOld([{ ...OLD[0]!, inspection_score }])[0]!.outcome;
    expect([at('91'), at('90'), at('71'), at('70'), at(undefined)]).toEqual(['good', 'caution', 'caution', 'bad', 'none']);
  });
});

describe('edges', () => {
  test('a broken id never reaches the city', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    expect(await king.place("1' or '1'='1")).toBeNull();
    expect(await king.search('  ')).toEqual([]);
    expect(fetcher).not.toHaveBeenCalled();
  });
  test('a missing Austin score is not turned into a number', () => {
    expect(parseAustin([{ facility_id: '1', inspectionid: '1', inspection_date: '2026-01-01' }])[0]).toMatchObject({
      name: 'Name not recorded', inspections: [{ outcome: 'none', label: 'Not scored' }],
    });
  });
  test('every outcome has a distinct shape', () => {
    const shapes = (Object.keys(OUTCOME_NAMES) as Outcome[]).map((outcome) => markShape(outcome).map((node) => node.outerHTML.replace(/class="[^"]*"/, '')).join());
    expect(new Set(shapes).size).toBe(shapes.length);
  });
});
