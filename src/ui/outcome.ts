import type { Inspection, Outcome } from '../lib/types';
import { formatDate } from '../lib/dates';
import { newestFirst } from '../lib/history';
import { h, s } from './dom';

export const OUTCOME_NAMES: Readonly<Record<Outcome, string>> = {
  good: 'Good result',
  caution: 'Some problems',
  bad: 'Failed or poor',
  closed: 'Closed by inspectors',
  reopened: 'Reopened',
  gone: 'Out of business',
  none: 'Not rated',
};

const STRIP_LENGTH = 12;

/** Every outcome has its own shape as well as its own colour. Drawn on a 16 by 16 grid. */
export function markShape(outcome: Outcome): SVGElement[] {
  const cls = `mark mark-${outcome}`;
  switch (outcome) {
    case 'good': return [s('circle', { cx: 8, cy: 8, r: 5.5, class: cls })];
    case 'caution': return [s('path', { d: 'M8 2 14.5 13.5H1.5Z', class: cls })];
    case 'bad': return [s('path', { d: 'M8 1 15 8 8 15 1 8Z', class: cls })];
    case 'closed': return [s('rect', { x: 1.5, y: 1.5, width: 13, height: 13, rx: 1.5, class: cls }), s('path', { d: 'M5 5l6 6M11 5l-6 6', class: 'mark-cross' })];
    case 'reopened': return [s('circle', { cx: 8, cy: 8, r: 5.5, class: cls }), s('path', { d: 'M5.4 8.2l1.8 1.8 3.4-3.7', class: 'mark-tick' })];
    case 'gone': return [s('rect', { x: 2.5, y: 2.5, width: 11, height: 11, class: cls })];
    case 'none': return [s('path', { d: 'M4 8h8', class: cls })];
  }
}

export const mark = (outcome: Outcome): SVGElement =>
  s('svg', { viewBox: '0 0 16 16', width: 16, height: 16, 'aria-hidden': 'true', class: 'mark-icon' }, ...markShape(outcome));

/** Recent results in the order they happened. */
export function strip(list: readonly Inspection[]): HTMLElement {
  const recent = newestFirst(list).slice(0, STRIP_LENGTH).reverse();
  const words = recent.map((item) => `${formatDate(item.date)}: ${item.label}`).join('. ');
  return h('span', { class: 'strip', role: 'img', 'aria-label': `Oldest to newest. ${words}` }, ...recent.map((item) => mark(item.outcome)));
}

export const legend = (outcomes: readonly Outcome[]): HTMLElement =>
  h('ul', { class: 'legend' }, ...outcomes.map((outcome) => h('li', {}, mark(outcome), OUTCOME_NAMES[outcome])));
