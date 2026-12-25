import { formatDate, today } from '../lib/dates';
import type { Inspection, Outcome, ScoreScale } from '../lib/types';
import { h, s } from './dom';
import { legend, markShape, OUTCOME_NAMES } from './outcome';

const LANES: readonly Outcome[] = ['closed', 'gone', 'bad', 'caution', 'reopened', 'good'];
const LANE_HEIGHT = 38;
const SCORE_HEIGHT = 230;
const MARGIN = { top: 26, right: 18, bottom: 30, left: 44 };
const LANE_LEFT = 148;
const MARK = 16;
const YEAR_LABEL_GAP = 46;

interface Plot {
  readonly height: number;
  readonly left: number;
  readonly y: (item: Inspection) => number;
  readonly guides: (right: number) => SVGElement[];
  /** Drawn last so that stems never run through the words. */
  readonly names: (right: number) => SVGElement[];
  readonly hasStems: boolean;
}

const time = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

export function niceMax(value: number): number {
  const step = value > 100 ? 50 : value > 40 ? 20 : 10;
  return Math.max(step, Math.ceil(value / step) * step);
}

function scorePlot(items: readonly Inspection[], scale: ScoreScale): Plot {
  const limits = scale.lines;
  const highest = Math.max(...items.map((item) => item.score ?? 0), scale.lines[0]?.value ?? 0);
  const max = scale.max ?? niceMax(highest);
  const bottom = MARGIN.top + SCORE_HEIGHT;
  const at = (value: number): number => bottom - (value / max) * SCORE_HEIGHT;
  return {
    height: bottom + MARGIN.bottom,
    left: MARGIN.left,
    y: (item) => at(item.score ?? 0),
    hasStems: true,
    guides: (right) => [
      ...[0, max / 2, max].flatMap((tick) => [
        s('line', { x1: MARGIN.left, x2: right, y1: at(tick), y2: at(tick), class: 'grid' }),
        s('text', { x: MARGIN.left - 10, y: at(tick) + 4, 'text-anchor': 'end' }, String(tick)),
      ]),
      ...limits.filter((line) => line.value <= max).map((line) =>
        s('line', { x1: MARGIN.left, x2: right, y1: at(line.value), y2: at(line.value), class: 'limit' })),
    ],
    names: (right) => limits.filter((line) => line.value <= max).map((line) =>
      s('text', { x: right, y: at(line.value) - 6, 'text-anchor': 'end', class: 'limit-name' }, line.label)),
  };
}

function lanePlot(items: readonly Inspection[]): Plot {
  const lanes = LANES.filter((lane) => items.some((item) => item.outcome === lane));
  const at = (outcome: Outcome): number => MARGIN.top + lanes.indexOf(outcome) * LANE_HEIGHT + LANE_HEIGHT / 2;
  return {
    height: MARGIN.top + lanes.length * LANE_HEIGHT + MARGIN.bottom,
    left: LANE_LEFT,
    y: (item) => at(item.outcome),
    hasStems: false,
    guides: (right) => lanes.flatMap((lane) => [
      s('line', { x1: LANE_LEFT, x2: right, y1: at(lane), y2: at(lane), class: 'grid' }),
      s('text', { x: 0, y: at(lane) + 4 }, OUTCOME_NAMES[lane]),
    ]),
    names: () => [],
  };
}

function yearTicks(x: (iso: string) => number, from: string, to: string, y: number): SVGElement[] {
  const years = Array.from({ length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) }, (_, i) => Number(from.slice(0, 4)) + i + 1);
  const gap = years.length > 1 ? x(`${years[1]}-01-01`) - x(`${years[0]}-01-01`) : Infinity;
  const every = Math.max(1, Math.ceil(YEAR_LABEL_GAP / gap));
  return years.filter((_, i) => i % every === 0).flatMap((year) => {
    const at = x(`${year}-01-01`);
    return [s('line', { x1: at, x2: at, y1: y - 6, y2: y, class: 'axis' }), s('text', { x: at, y: y + 16, 'text-anchor': 'middle' }, String(year))];
  });
}

/** What the chart can show: scored visits when the city scores, otherwise every judged one. */
export function chartable(list: readonly Inspection[], scale?: ScoreScale): Inspection[] {
  return list
    .filter((item) => item.outcome !== 'none' && (!scale || item.score !== undefined))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function historyChart(list: readonly Inspection[], scale: ScoreScale | undefined, ate: string | null, onPick: (item: Inspection) => void): HTMLElement | null {
  const items = chartable(list, scale);
  if (items.length < 2) return null;
  const plot = scale ? scorePlot(items, scale) : lanePlot(items);
  const from = [items[0]!.date, ...(ate ? [ate] : [])].sort()[0]!;
  const to = today();
  const canvas = s('svg', { class: 'chart', role: 'group', tabindex: 0, 'aria-label': `Timeline of ${items.length} inspections. Use the left and right arrow keys to read each one.`, height: plot.height });
  const tip = h('div', { class: 'tip', role: 'status', hidden: true });
  let active = -1;
  let positions: readonly { x: number; y: number }[] = [];

  const show = (index: number): void => {
    const item = items[index];
    const at = positions[index];
    active = item ? index : -1;
    canvas.querySelectorAll('.point').forEach((node, i) => node.classList.toggle('is-active', i === active));
    tip.hidden = !item;
    if (!item || !at) return;
    tip.replaceChildren(h('strong', {}, item.label), h('span', {}, formatDate(item.date)), h('span', {}, item.type));
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(Math.max(at.x, half), Math.max(half, canvas.clientWidth - half))}px`;
    tip.style.top = `${at.y - MARK}px`;
  };

  const draw = (): void => {
    const width = canvas.clientWidth || 640;
    const right = width - MARGIN.right;
    const left = plot.left + MARK;
    const span = Math.max(1, time(to) - time(from));
    const x = (iso: string): number => left + ((time(iso) - time(from)) / span) * (right - MARK - left);
    const base = plot.height - MARGIN.bottom;
    positions = items.map((item) => ({ x: x(item.date), y: plot.y(item) }));
    canvas.setAttribute('viewBox', `0 0 ${width} ${plot.height}`);
    canvas.replaceChildren(
      ...plot.guides(right),
      ...yearTicks(x, from, to, base),
      ...(ate ? [
        s('line', { x1: x(ate), x2: x(ate), y1: MARGIN.top - 6, y2: base, class: 'ate' }),
        s('text', { x: x(ate), y: 12, 'text-anchor': x(ate) > width - 60 ? 'end' : x(ate) < left + 40 ? 'start' : 'middle', class: 'ate-name' }, 'You ate here'),
      ] : []),
      ...(plot.hasStems ? positions.map((p) => s('line', { x1: p.x, x2: p.x, y1: p.y, y2: base, class: 'stem' })) : []),
      ...plot.names(right),
      ...items.map((item, i) => s('g', { class: 'point', transform: `translate(${positions[i]!.x - MARK / 2} ${positions[i]!.y - MARK / 2})` }, ...markShape(item.outcome))),
    );
  };

  const nearest = (event: PointerEvent): number => {
    const box = canvas.getBoundingClientRect();
    const distance = (p: { x: number; y: number }): number => Math.hypot(p.x - (event.clientX - box.left), (p.y - (event.clientY - box.top)) / 3);
    return positions.reduce((best, p, i) => (distance(p) < distance(positions[best]!) ? i : best), 0);
  };
  canvas.addEventListener('pointermove', (event) => show(nearest(event)));
  canvas.addEventListener('pointerleave', () => show(-1));
  canvas.addEventListener('focus', () => { if (active < 0) show(items.length - 1); });
  canvas.addEventListener('blur', () => show(-1));
  canvas.addEventListener('click', () => { const item = items[active]; if (item) onPick(item); });
  canvas.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (step) { event.preventDefault(); show(Math.min(items.length - 1, Math.max(0, active + step))); }
    const item = items[active];
    if (event.key === 'Enter' && item) onPick(item);
  });

  draw();
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(canvas);
  const present = LANES.filter((lane) => items.some((item) => item.outcome === lane));
  return h('figure', { class: 'chart-box' },
    h('figcaption', {}, scale ? scale.title : 'Result of each visit'),
    h('div', { class: 'chart-wrap' }, canvas, tip),
    scale ? legend(present) : null);
}
