import { cityById } from '../lib/cities';
import { beforeYouGo, repeatProblems } from '../lib/before';
import { formatDate, isIsoDate, today } from '../lib/dates';
import { aroundVisit, currentStatus, newestFirst, summarise } from '../lib/history';
import type { City, Inspection, Place, Violation } from '../lib/types';
import { historyChart } from './chart';
import { h } from './dom';
import { mark } from './outcome';
import { placeRow } from './results';
import { placeLink } from './routes';
import { isAbort, messageOf, notice, topBar } from './shell';

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export function summaryText(list: readonly Inspection[]): string {
  const { total, closures, failures, first } = summarise(list);
  if (!first) return 'The city has not published an inspection for this place yet.';
  const parts = [`${plural(total, 'inspection', 'inspections')} on record since ${formatDate(first)}`];
  if (closures > 0) parts.push(`closed by inspectors ${closures === 1 ? 'once' : `${closures} times`}`);
  if (failures > 0) parts.push(`${plural(failures, 'failed or poor result', 'failed or poor results')}`);
  return `${parts.join(', ')}.`;
}

const violationItem = (item: Violation): HTMLElement =>
  h('li', { class: item.severe ? 'is-severe' : undefined },
    item.tag ? h('span', { class: 'tag' }, item.tag) : null,
    h('span', {}, item.text),
    item.detail ? h('details', {}, h('summary', {}, 'Inspector’s notes'), h('p', {}, item.detail)) : null);

function violationsBlock(item: Inspection, city: City): HTMLElement | null {
  if (item.violations.length === 0) return city.hasViolations ? h('p', { class: 'quiet' }, 'No violations listed.') : null;
  const severe = item.violations.filter((violation) => violation.severe).length;
  const sorted = [...item.violations].sort((a, b) => Number(b.severe) - Number(a.severe));
  return h('details', { class: 'violations', open: item.outcome === 'closed' },
    h('summary', {}, plural(item.violations.length, 'violation', 'violations') + (severe > 0 ? `, ${severe} serious` : '')),
    city.violationNote ? h('p', { class: 'quiet' }, city.violationNote) : null,
    h('ul', {}, ...sorted.map(violationItem)));
}

function entry(item: Inspection, city: City): HTMLElement {
  return h('li', { class: 'entry', id: `on-${item.id}`, tabindex: -1 },
    h('div', { class: 'entry-when' }, h('time', { datetime: item.date }, formatDate(item.date)), h('span', {}, item.type)),
    h('div', { class: 'entry-what' },
      h('p', { class: `chip paper-${item.outcome}` }, mark(item.outcome), h('b', {}, item.label)),
      violationsBlock(item, city)));
}

function statusTicket(place: Place, city: City): HTMLElement {
  const status = currentStatus(place.inspections);
  if (!status) return h('div', { class: 'ticket paper-none' }, h('strong', {}, 'No rated inspection yet'));
  return h('div', { class: `ticket paper-${status.outcome}` },
    h('span', { class: 'ticket-date' }, `Latest result, ${formatDate(status.date)}`),
    h('strong', {}, status.label),
    h('span', {}, city.authority),
    status.outcome === 'closed' ? h('span', { class: 'ticket-reason' }, 'It may have reopened since. The city has not published a reopening.') : null);
}

function repeatBlock(place: Place, city: City): HTMLElement | null {
  const { outOf, problems } = repeatProblems(place.inspections);
  if (problems.length === 0) return null;
  return h('div', { class: 'repeats' },
    h('h2', {}, city.violationNote ? 'Rules it keeps getting cited for' : 'What keeps coming up'),
    h('ul', {}, ...problems.map((problem) => h('li', {}, h('b', {}, `${problem.count} of its last ${outOf} inspections`), h('span', {}, problem.text)))));
}

function visitBox(ate: string | null, onChange: (date: string | null) => void): { box: HTMLElement; answer: HTMLElement } {
  const input = h('input', { type: 'date', id: 'ate', max: today(), onchange: () => onChange(isIsoDate(input.value) && input.value <= today() ? input.value : null) });
  input.value = ate ?? '';
  const answer = h('p', { class: 'visit-answer', 'aria-live': 'polite' });
  return { answer, box: h('div', { class: 'visit' }, h('label', { for: 'ate' }, 'Already ate here? Pick the day'), input, answer) };
}

function jumpTo(item: Inspection): void {
  const target = document.getElementById(`on-${item.id}`);
  target?.scrollIntoView({ block: 'center' });
  target?.focus({ preventScroll: true });
}

function renderPlace(root: HTMLElement, first: Place, city: City, startAte: string | null, signal: AbortSignal): void {
  let place = first;
  let ate = startAte;
  const verdict = h('p', { class: 'verdict' });
  const summary = h('p', { class: 'summary' });
  const repeats = h('div', {});
  const ticket = h('div', { class: 'hang' });
  const chart = h('div', {});
  const list = h('ol', { class: 'entries' });
  const extra = h('div', { class: 'extra' });
  const others = h('div', {});

  const visit = visitBox(ate, (date) => {
    ate = date;
    history.replaceState(null, '', placeLink(city.id, place.id, ate));
    drawVisit();
  });
  const drawVisit = (): void => {
    visit.answer.textContent = ate ? aroundVisit(place.inspections, ate).sentence : '';
    const figure = historyChart(place.inspections, city.scale, ate, jumpTo);
    chart.replaceChildren(...(figure ? [figure] : []));
  };
  const draw = (): void => {
    const repeated = repeatBlock(place, city);
    verdict.textContent = beforeYouGo(place.inspections, today());
    summary.textContent = summaryText(place.inspections);
    repeats.replaceChildren(...(repeated ? [repeated] : []));
    ticket.replaceChildren(statusTicket(place, city));
    drawVisit();
  };

  document.title = `${place.name}, ${city.name} | Kitchen Record`;
  root.replaceChildren(
    h('div', { class: 'hero hero-place' },
      h('div', { class: 'place-head' },
        h('div', {},
          h('h1', { tabindex: -1 }, place.name),
          h('p', { class: 'address' }, [place.address, place.kind].filter(Boolean).join(' · ')),
          place.otherNames.length > 0 ? h('p', { class: 'address' }, `Also recorded as ${place.otherNames.join(', ')}`) : null,
          verdict,
          summary,
          repeats),
        ticket)),
    h('div', { class: 'band' }, chart, place.inspections.length > 0 ? visit.box : null, extra, h('h2', {}, 'Every inspection'), list, others,
      h('section', { class: 'about' },
        h('h2', {}, 'About this record'),
        h('p', {}, h('b', {}, 'Goes back: '), city.covers),
        h('p', {}, h('b', {}, 'Results: '), city.scoring),
        h('p', {}, h('b', {}, 'Closures: '), city.closing),
        h('a', { href: city.sourceUrl, rel: 'noreferrer', target: '_blank' }, `Open the ${city.name} data`))));
  list.replaceChildren(...place.inspections.map((item) => entry(item, city)));
  draw();
  root.querySelector('h1')?.focus({ preventScroll: true });

  const addEarlier = async (): Promise<void> => {
    if (!city.earlier) return;
    extra.replaceChildren(h('p', { class: 'wait' }, 'Looking for older records'));
    try {
      const older = await city.earlier(place, signal);
      if (signal.aborted) return;
      place = { ...place, inspections: newestFirst([...first.inspections, ...older.inspections]) };
      extra.replaceChildren(...(older.note ? [h('p', { class: 'notice' }, older.note)] : []));
      if (older.inspections.length === 0) return;
      // The older datasets all end before the current one starts. Adding below keeps whatever the reader has open.
      list.append(...newestFirst(older.inspections).map((item) => entry(item, city)));
      draw();
    } catch (error) {
      if (isAbort(error) || signal.aborted) return;
      extra.replaceChildren(notice(`Older records are missing from this page. ${messageOf(error)}`, () => void addEarlier()));
    }
  };
  const addNeighbours = async (): Promise<void> => {
    try {
      const found = await city.sameAddress(place, signal);
      if (signal.aborted || found.length === 0) return;
      others.replaceChildren(
        h('h2', {}, 'Other records at this address'),
        h('p', { class: 'quiet' }, 'These could be neighbours in the same building, or the same kitchen under an earlier name.'),
        h('ul', { class: 'rows' }, ...found.map(placeRow)));
    } catch (error) {
      if (isAbort(error) || signal.aborted) return;
      others.replaceChildren(notice(`Could not check for other records at this address. ${messageOf(error)}`, () => void addNeighbours()));
    }
  };
  void addEarlier();
  void addNeighbours();
}

export function placeView(cityId: string, placeId: string, ate: string | null, signal: AbortSignal): HTMLElement {
  const city = cityById(cityId);
  const root = h('div', { class: 'place' });
  const message = (title: string, ...children: HTMLElement[]): void => {
    const heading = h('h1', { tabindex: -1 }, title);
    root.replaceChildren(h('div', { class: 'band' }, heading, ...children));
    heading.focus({ preventScroll: true });
  };
  const load = async (): Promise<void> => {
    if (!city) return message('That city is not covered here');
    message(`Getting the record from ${city.name}`);
    try {
      const place = await city.place(placeId, signal);
      if (signal.aborted) return;
      if (place) renderPlace(root, place, city, ate, signal);
      else message('No record with that number', h('p', {}, `${city.name} may have removed it. ${city.covers}`));
    } catch (error) {
      if (!isAbort(error) && !signal.aborted) message('This record did not load', notice(messageOf(error), () => void load()));
    }
  };
  void load();
  return h('div', {}, topBar('', city?.id ?? null), root);
}
