const MS_PER_DAY = 86_400_000;
const formatter = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

const toUtc = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = toUtc(value);
  return !Number.isNaN(time) && new Date(time).toISOString().slice(0, 10) === value;
}

/** The calendar day of an API timestamp, taken as written. */
export function toIsoDate(value: string | undefined): string | null {
  const day = value?.slice(0, 10) ?? '';
  return isIsoDate(day) ? day : null;
}

export const formatDate = (iso: string): string => formatter.format(toUtc(iso));

export const daysBetween = (from: string, to: string): number => Math.round((toUtc(to) - toUtc(from)) / MS_PER_DAY);

/** Today where the reader is, not in UTC. */
export function today(now: Date = new Date()): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
