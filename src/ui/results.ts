import { CITIES, cityById } from '../lib/cities';
import { closedLately } from '../lib/before';
import { formatDate, today } from '../lib/dates';
import { currentStatus } from '../lib/history';
import type { City, Place } from '../lib/types';
import { h } from './dom';
import { mark, strip } from './outcome';
import { placeLink, searchLink } from './routes';
import { isAbort, messageOf, notice, topBar } from './shell';

const PREVIEW = 8;
const SEARCH_LIMIT = 40;

export function placeRow(place: Place): HTMLElement {
  const status = currentStatus(place.inspections);
  const closure = status?.outcome === 'closed' ? null : closedLately(place.inspections, today());
  return h('li', {}, h('a', { class: 'row', href: placeLink(place.cityId, place.id) },
    h('span', { class: 'row-name' }, h('strong', {}, place.name), h('span', {}, place.address || 'No address on record'),
      closure ? h('span', { class: 'row-warning' }, mark('closed'), `Closed by inspectors on ${formatDate(closure.date)}`) : null),
    place.inspections.length > 0 ? strip(place.inspections) : null,
    status
      ? h('span', { class: `chip paper-${status.outcome}` }, h('b', {}, status.label), h('span', {}, formatDate(status.date)))
      : h('span', { class: 'chip paper-none' }, h('b', {}, place.inspections.length > 0 ? 'Not rated yet' : 'Not inspected yet'))));
}

function countText(count: number): string {
  if (count >= SEARCH_LIMIT) return `The ${SEARCH_LIMIT} most recently inspected matches. Add a street to narrow it down.`;
  return `${count} ${count === 1 ? 'place' : 'places'}`;
}

async function fillCity(section: HTMLElement, city: City, query: string, isOnly: boolean, signal: AbortSignal): Promise<void> {
  const body = section.querySelector('.city-body')!;
  body.replaceChildren(h('p', { class: 'wait' }, 'Searching'));
  try {
    const places = await city.search(query, signal);
    if (signal.aborted) return;
    const shown = isOnly ? places : places.slice(0, PREVIEW);
    body.replaceChildren(
      h('p', { class: 'count' }, places.length > 0 ? countText(places.length) : 'Nothing found here.'),
      ...(shown.length > 0 ? [h('ul', { class: 'rows' }, ...shown.map(placeRow))] : []),
      ...(shown.length < places.length ? [h('a', { class: 'more', href: searchLink(query, city.id) }, `Show all ${places.length} in ${city.name}`)] : []),
    );
  } catch (error) {
    if (isAbort(error) || signal.aborted) return;
    body.replaceChildren(notice(messageOf(error), () => void fillCity(section, city, query, isOnly, signal)));
  }
}

export function resultsView(query: string, cityId: string | null, signal: AbortSignal): HTMLElement {
  const only = cityById(cityId);
  const sections = (only ? [only] : CITIES).map((city) => {
    const section = h('section', { class: 'city' }, h('h2', {}, city.name), h('div', { class: 'city-body', 'aria-live': 'polite' }));
    if (query) void fillCity(section, city, query, Boolean(only), signal);
    return section;
  });
  const tab = (label: string, id: string | null): HTMLElement =>
    h('a', { href: searchLink(query, id), ...((only?.id ?? null) === id ? { 'aria-current': 'page' } : {}) }, label);
  return h('div', {},
    topBar(query, only?.id ?? null),
    h('div', { class: 'band' },
      h('h1', { tabindex: -1 }, query ? `Places matching “${query}”` : 'Type a restaurant name to search'),
      query ? h('nav', { class: 'tabs', 'aria-label': 'Cities' }, tab('All cities', null), ...CITIES.map((city) => tab(city.name, city.id))) : null,
      ...(query ? sections : [])));
}
