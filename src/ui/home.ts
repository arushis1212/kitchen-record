import { CITIES } from '../lib/cities';
import { formatDate } from '../lib/dates';
import type { City, Closure, Inspection } from '../lib/types';
import { h } from './dom';
import { placeLink, searchLink } from './routes';
import { brand, isAbort, messageOf, notice, searchForm } from './shell';

const PER_CITY = 4;
const EXAMPLES = ['momo', 'dumpling', 'pizza', 'taqueria'];

const closing = CITIES.filter((city) => city.recentClosures !== null);

function nextText(next: Inspection): string {
  return next.outcome === 'reopened' ? `Reopened ${formatDate(next.date)}` : `Next result ${formatDate(next.date)}: ${next.label}`;
}

function closureTicket(city: City, { place, closure, next }: Closure): HTMLElement {
  const reason = closure.violations.find((item) => item.severe) ?? closure.violations[0];
  return h('li', {}, h('a', { class: `ticket ${next ? 'is-over' : ''}`, href: placeLink(city.id, place.id) },
    h('span', { class: 'ticket-date' }, formatDate(closure.date)),
    h('strong', {}, place.name),
    h('span', {}, city.name),
    h('span', { class: 'ticket-label' }, closure.label),
    next ? h('b', {}, nextText(next)) : null,
    reason ? h('span', { class: 'ticket-reason' }, `Cited for: ${reason.text}`) : null));
}

async function fillRail(rail: HTMLElement, signal: AbortSignal): Promise<void> {
  const results = await Promise.allSettled(closing.map((city) => city.recentClosures!(PER_CITY, signal)));
  if (signal.aborted) return;
  const found = results.flatMap((result, i) => (result.status === 'fulfilled' ? result.value.map((closure) => ({ city: closing[i]!, closure })) : []))
    .sort((a, b) => b.closure.closure.date.localeCompare(a.closure.closure.date));
  const failed = results.flatMap((result, i) => (result.status === 'rejected' && !isAbort(result.reason) ? [`${closing[i]!.name}: ${messageOf(result.reason)}`] : []));
  rail.replaceChildren(
    ...(found.length > 0 ? [h('ul', { class: 'rail-list' }, ...found.map(({ city, closure }) => closureTicket(city, closure)))] : []),
    ...(failed.length > 0 ? [notice(failed.join(' '), () => void fillRail(rail, signal))] : []),
    ...(found.length + failed.length === 0 ? [h('p', { class: 'rail-wait' }, 'No recent closures were published.')] : []));
}

const coverage = (): HTMLElement =>
  h('section', { class: 'band' },
    h('h2', {}, 'What each city publishes'),
    h('div', { class: 'cities' }, ...CITIES.map((city) => h('article', {},
      h('h3', {}, city.name),
      h('p', {}, h('b', {}, 'Goes back: '), city.covers),
      h('p', {}, h('b', {}, 'Results: '), city.scoring),
      h('p', {}, h('b', {}, 'Closures: '), city.closing),
      h('a', { href: city.sourceUrl, rel: 'noreferrer', target: '_blank' }, `Open the ${city.name} data`)))));

export function homeView(signal: AbortSignal): HTMLElement {
  const rail = h('div', { class: 'rail-body', 'aria-live': 'polite' }, h('p', { class: 'rail-wait' }, 'Loading the latest closures from the cities.'));
  void fillRail(rail, signal);
  return h('div', {},
    h('div', { class: 'hero' },
      h('header', { class: 'top' }, brand()),
      h('div', { class: 'hero-text' },
        h('h1', { tabindex: -1 }, 'Check the kitchen before you go'),
        h('p', {}, 'Look up a restaurant and see what health inspectors found: its latest result, what keeps going wrong, and any closures the city has published.'),
        searchForm('', null, 'home'),
        h('p', { class: 'examples' }, 'Try ', ...EXAMPLES.map((word) => h('a', { href: searchLink(word) }, word)))),
      h('section', { class: 'rail', 'aria-labelledby': 'rail-title' },
        h('h2', { id: 'rail-title' }, 'Closed by inspectors lately'),
        rail)),
    coverage());
}
