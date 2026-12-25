import { daysBetween, formatDate } from './dates';
import { currentStatus, newestFirst } from './history';
import type { Inspection, Outcome } from './types';

const RECENT_DAYS = 730;
const YEAR_DAYS = 365;
const LOOK_BACK = 5;
const MAX_PROBLEMS = 3;

/** The newest closure from the last two years. */
export const closedLately = (list: readonly Inspection[], now: string): Inspection | null =>
  newestFirst(list).find((item) => item.outcome === 'closed' && daysBetween(item.date, now) <= RECENT_DAYS) ?? null;

const LATEST: Readonly<Partial<Record<Outcome, { text: string; joiner: string }>>> = {
  good: { text: 'Its latest inspection went well', joiner: ', but' },
  caution: { text: 'Inspectors found some problems last time', joiner: ', and' },
  bad: { text: 'Its latest inspection went badly', joiner: ', and' },
};

function headline(latest: Inspection, closure: Inspection | null): string {
  const day = formatDate(latest.date);
  if (latest.outcome === 'closed') return `Inspectors closed it on ${day}. No reopening is on record.`;
  if (latest.outcome === 'reopened') {
    return closure ? `Inspectors closed it on ${formatDate(closure.date)} and let it reopen on ${day}.` : `Inspectors let it reopen on ${day}.`;
  }
  const words = LATEST[latest.outcome];
  if (!words) return 'The city lists it as out of business.';
  return closure ? `${words.text}${words.joiner} inspectors closed it on ${formatDate(closure.date)}.` : `${words.text}.`;
}

/** One plain answer for someone deciding where to eat. It restates the city's record and is not a rating. */
export function beforeYouGo(list: readonly Inspection[], now: string): string {
  const latest = currentStatus(list);
  if (!latest) return 'No inspection result to go on yet.';
  const text = headline(latest, closedLately(list, now));
  const years = Math.floor(daysBetween(latest.date, now) / YEAR_DAYS);
  if (years < 1 || latest.outcome === 'gone') return text;
  return `${text} That was over ${years === 1 ? 'a year' : `${years} years`} ago, so things may have changed.`;
}

export interface Problem { readonly code: string; readonly text: string; readonly count: number }

const firstSentence = (text: string): string => text.split(/(?<=\.)\s/)[0] ?? text;

/** Violations cited at two or more of the last few rated inspections. */
export function repeatProblems(list: readonly Inspection[]): { outOf: number; problems: Problem[] } {
  const recent = newestFirst(list).filter((item) => item.outcome !== 'none').slice(0, LOOK_BACK);
  const cited = recent.flatMap((item) => item.violations);
  // San Francisco does not mark any violation as serious, so there every one counts.
  const counted = cited.some((item) => item.severe) ? cited.filter((item) => item.severe) : cited;
  const texts = new Map([...counted].reverse().flatMap((item) => (item.code ? [[item.code, firstSentence(item.text)] as const] : [])));
  const problems = [...texts]
    .map(([code, text]) => ({ code, text, count: recent.filter((item) => item.violations.some((violation) => violation.code === code)).length }))
    .filter((problem) => problem.count > 1)
    .sort((a, b) => b.count - a.count)
    .slice(0, MAX_PROBLEMS);
  return { outOf: recent.length, problems };
}
