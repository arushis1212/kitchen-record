import { toInspections, toPlaces } from '../group';
import { addressSearch, fetchRows } from '../socrata';
import { collapse, squash, streetKey, titleCase } from '../text';
import type { Earlier, Inspection, Outcome, Place, Row, Violation } from '../types';
import { createCity } from './create';

const HOST = 'data.sf.gov';
const CURRENT = { host: HOST, dataset: 'tvy3-wexg' };
const MIDDLE = { host: HOST, dataset: '5tti-66ds' };
const OLD = { host: HOST, dataset: 'pyih-qa8i' };
const OLD_GOOD_ABOVE = 90;
const OLD_POOR_UP_TO = 70;
const EARLIER_ROWS = 5000;

function statusOf(status: string | undefined): { outcome: Outcome; label: string } {
  // The 2020 to 2023 data spells "conditional" four different ways.
  if (/^cond/i.test(status ?? '')) return { outcome: 'caution', label: 'Conditional pass' };
  if (/^clos/i.test(status ?? '')) return { outcome: 'closed', label: 'Closure' };
  if (/^pass/i.test(status ?? '')) return { outcome: 'good', label: 'Pass' };
  return { outcome: 'none', label: 'Not rated' };
}

const SERIOUS_FIRST: readonly Outcome[] = ['closed', 'caution', 'good'];

/** Two results can share a day and type. The most serious leads and the others are still named. */
function combinedStatus(rows: readonly Row[]): { outcome: Outcome; label: string } {
  const results = new Map(rows.map((row) => statusOf(row.facility_rating_status)).map((result) => [result.outcome, result]));
  const [first, ...others] = SERIOUS_FIRST.flatMap((outcome) => results.get(outcome) ?? []);
  if (!first) return statusOf(undefined);
  return others.length === 0 ? first : { ...first, label: `${first.label}, also recorded as ${others.map((other) => other.label).join(' and ')}` };
}

const CODED = /(\d{5,6}[\d\s.,()a-zA-Z-]*?)\s-\s(.+?)(?=,\s+\d{5,6}\b|$)/gs;

/** "114002, 114002.1 - Cool food quickly., 113977 - No smoking." holds two violations. */
export function parseSfCodes(text: string): Violation[] {
  const found = [...text.matchAll(CODED)].map((match) => ({ code: squash(match[1]!), text: squash(match[2]!), severe: false }));
  return found.length > 0 ? found : [{ text: squash(text), severe: false }];
}

export const parseSf = (rows: readonly Row[]): Place[] =>
  toPlaces(rows, 'sf', 'permit_number', 'inspection_date', (row) => titleCase(row.dba ?? ''), (newest, group) => ({
    address: titleCase(newest.street_address_clean ?? newest.street_address ?? ''),
    ...(newest.permit_type ? { kind: titleCase(newest.permit_type.replace(/^[HJ]\d+R?\s*-\s*/, '')) } : {}),
    inspections: toInspections(group, 'inspection_date', (row) => `${row.inspection_date ?? ''}|${row.inspection_type ?? ''}`, (list, row, id, date) => ({
      id,
      date,
      type: row.inspection_type ?? 'Inspection',
      ...combinedStatus(list),
      violations: list.flatMap((item) => (item.violation_codes ? parseSfCodes(item.violation_codes) : [])),
    })),
  }));

export const parseSfMiddle = (rows: readonly Row[]): Inspection[] =>
  toInspections(rows, 'date', (row) => row.inspection_id, (list, row, id, date) => ({
    id,
    date,
    type: titleCase((row.inspection_type ?? 'Inspection').toUpperCase()),
    ...statusOf(row.facility_status),
    violations: list.flatMap((item) => {
      if (!item.description) return [];
      const severe = item.violation_observed === 'Major';
      const tag = item.violation_observed ? { tag: item.violation_observed } : {};
      return [{ text: squash(item.description.replace(/\[\s*date violation corrected.*?\]/i, '')), severe, ...tag }];
    }),
  }));

function oldResult(score: number | undefined): { outcome: Outcome; label: string; score?: number } {
  if (score === undefined) return { outcome: 'none', label: 'Not scored' };
  const label = `Score ${score} out of 100`;
  if (score <= OLD_POOR_UP_TO) return { outcome: 'bad', label, score };
  return { outcome: score > OLD_GOOD_ABOVE ? 'good' : 'caution', label, score };
}

export const parseSfOld = (rows: readonly Row[]): Inspection[] =>
  toInspections(rows, 'inspection_date', (row) => row.inspection_id, (list, row, id, date) => ({
    id,
    date,
    type: row.inspection_type ?? 'Inspection',
    ...oldResult(row.inspection_score === undefined ? undefined : Number(row.inspection_score)),
    violations: list.flatMap((item) => (item.violation_description
      ? [{ text: squash(item.violation_description), severe: item.risk_category === 'High Risk', ...(item.risk_category ? { tag: item.risk_category } : {}) }]
      : [])),
  }));

const LEGAL_ENDINGS = /\b(LLC|INC|CORP|LTD|RESTAURANT)\b\.?/g;
const plainName = (name: string): string => collapse(name.toUpperCase().replace(LEGAL_ENDINGS, ''));

/** Same address and same name. A longer name can be another business, such as a cafe inside a shop. */
export function isSamePlace(place: Place, name: string, address: string): boolean {
  const key = streetKey(place.address);
  if (!key || streetKey(address) !== key) return false;
  const theirs = plainName(name);
  return theirs !== '' && [place.name, ...place.otherNames].some((ours) => plainName(ours) === theirs);
}

/**
 * The city split its history into three datasets with different ids, so older
 * visits are matched by name and address. When two current permits fit, there
 * is no telling whose visits they were, so neither gets them.
 */
async function earlier(place: Place, signal?: AbortSignal): Promise<Earlier> {
  const key = streetKey(place.address);
  if (!key) return { inspections: [] };
  const [current, middle, old] = await Promise.all([
    fetchRows(CURRENT, { select: 'permit_number,dba,street_address_clean', where: addressSearch(['street_address_clean'], key), group: 'permit_number,dba,street_address_clean', limit: EARLIER_ROWS }, signal),
    fetchRows(MIDDLE, { where: addressSearch(['address'], key), limit: EARLIER_ROWS }, signal),
    fetchRows(OLD, { where: addressSearch(['business_address'], key), limit: EARLIER_ROWS }, signal),
  ]);
  const inspections = [
    ...parseSfMiddle(middle.filter((row) => isSamePlace(place, row.name ?? '', row.address ?? ''))),
    ...parseSfOld(old.filter((row) => isSamePlace(place, row.business_name ?? '', row.business_address ?? ''))),
  ];
  const permits = new Set(current.filter((row) => isSamePlace(place, row.dba ?? '', row.street_address_clean ?? '')).map((row) => row.permit_number));
  if (inspections.length === 0 || permits.size <= 1) return { inspections };
  return { inspections: [], note: 'There are visits from before 2024 under this name and address, but more than one current permit matches them. They are left out because the city does not say which one they belong to.' };
}

const NOT_FOOD = ['TOBACCO', 'LAUNDR', 'MASSAGE', 'TATTOO', 'KENNEL', 'PET SHOP', 'PET HOSPITAL'];

export const sf = createCity({
  id: 'sf',
  name: 'San Francisco',
  authority: 'San Francisco Department of Public Health',
  covers: 'October 2016 to now, joined from three separate city datasets by name and address. Search finds places inspected since 2024.',
  scoring: 'Pass, Conditional pass or Closure since 2020. Before that, a score out of 100 where higher is better.',
  closing: 'A Closure result means the inspector shut the place.',
  sourceUrl: 'https://data.sf.gov/d/tvy3-wexg',
  hasViolations: true,
  violationNote: 'Since 2024, each line is what the inspector told them to fix.',
  source: CURRENT,
  idField: 'permit_number',
  idPattern: /^[\w-]+$/,
  dateField: 'inspection_date',
  nameFields: ['dba'],
  addressFields: ['street_address_clean'],
  briefColumns: ['dba', 'permit_type', 'street_address_clean', 'inspection_type', 'facility_rating_status'],
  detailColumns: ['violation_codes'],
  only: NOT_FOOD.map((word) => `upper(coalesce(permit_type,'')) not like '%${word}%'`).join(' AND '),
  closureWhere: "facility_rating_status='Closure'",
  parse: parseSf,
  earlier,
});
