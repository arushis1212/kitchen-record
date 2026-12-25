import { daysBetween } from './dates';
import type { Inspection, Outcome } from './types';

const isJudged = (inspection: Inspection): boolean => inspection.outcome !== 'none';

/** Order for several records on one day, newest first: a reopening follows a closure. */
const SAME_DAY: Readonly<Record<Outcome, number>> = { gone: 0, reopened: 1, closed: 2, bad: 3, caution: 4, good: 5, none: 6 };

export const newestFirst = (list: readonly Inspection[]): Inspection[] =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || SAME_DAY[a.outcome] - SAME_DAY[b.outcome]);

export const currentStatus = (list: readonly Inspection[]): Inspection | null => newestFirst(list).find(isJudged) ?? null;

export interface Summary {
  readonly total: number;
  readonly closures: number;
  readonly failures: number;
  readonly first: string | null;
  readonly last: string | null;
}

export function summarise(list: readonly Inspection[]): Summary {
  const sorted = newestFirst(list);
  // One closure can be filed under two inspection types on the same day.
  const daysWith = (outcome: Outcome): number =>
    new Set(sorted.filter((item) => item.outcome === outcome).map((item) => item.date)).size;
  return {
    total: sorted.length,
    closures: daysWith('closed'),
    failures: daysWith('bad'),
    first: sorted.at(-1)?.date ?? null,
    last: sorted[0]?.date ?? null,
  };
}

export interface Visit {
  readonly before: Inspection | null;
  readonly after: Inspection | null;
  readonly daysBefore: number | null;
  readonly daysAfter: number | null;
  readonly sentence: string;
}

const days = (count: number): string => `${count} ${count === 1 ? 'day' : 'days'}`;

function visitSentence(sameDay: Inspection | null, before: Inspection | null, after: Inspection | null, date: string): string {
  if (sameDay?.outcome === 'closed') return 'Inspectors closed it the day you ate here.';
  if (sameDay) return `It was inspected the day you ate here: ${sameDay.label}.`;
  if (before?.outcome === 'closed') {
    return `Inspectors closed it ${days(daysBetween(before.date, date))} before, with no reopening on record by that date.`;
  }
  if (after?.outcome === 'closed') return `${days(daysBetween(date, after.date))} after you ate here, inspectors closed it.`;
  const next = after ? `${days(daysBetween(date, after.date))} after: ${after.label}.` : '';
  if (before) {
    const last = `The last rated inspection was ${days(daysBetween(before.date, date))} before: ${before.label}.`;
    return after ? `${last} The next one came ${next}` : `${last} No newer rated inspection is on record.`;
  }
  return after ? `The first rated inspection on record came ${next}` : 'There are no inspections on record to compare.';
}

/** A closure wins over anything else recorded that day, so it can never be hidden. */
const mostSerious = (judged: readonly Inspection[], date: string): Inspection | null => {
  const that = judged.filter((item) => item.date === date);
  return that.find((item) => item.outcome === 'closed') ?? that[0] ?? null;
};

/** The first rated result after a closure, or null if there is none yet. */
export function afterClosure(list: readonly Inspection[], closure: Inspection): Inspection | null {
  const judged = newestFirst(list).filter(isJudged);
  const index = judged.findIndex((item) => item.date === closure.date && item.outcome === 'closed');
  return index > 0 ? judged.slice(0, index).filter((item) => item.outcome !== 'closed').at(-1) ?? null : null;
}

/** The inspections on either side of the day someone ate at a place. */
export function aroundVisit(list: readonly Inspection[], date: string): Visit {
  const judged = newestFirst(list).filter(isJudged);
  const before = judged.find((item) => item.date < date) ?? null;
  const nextDate = judged.filter((item) => item.date > date).at(-1)?.date;
  const after = nextDate ? mostSerious(judged, nextDate) : null;
  const sameDay = mostSerious(judged, date);
  return {
    before,
    after,
    daysBefore: before && daysBetween(before.date, date),
    daysAfter: after && daysBetween(date, after.date),
    sentence: visitSentence(sameDay, before, after, date),
  };
}
