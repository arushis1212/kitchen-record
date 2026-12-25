import { toInspections, toPlaces } from '../group';
import { squash, titleCase } from '../text';
import type { Outcome, Place, Row } from '../types';
import { createCity } from './create';

const B_STARTS = 14;
const C_STARTS = 28;

function outcomeOf(action: string, score: number | undefined): Outcome {
  if (/re-?opened/i.test(action)) return 'reopened';
  if (/closed/i.test(action)) return 'closed';
  if (score === undefined) return 'none';
  if (score >= C_STARTS) return 'bad';
  return score >= B_STARTS ? 'caution' : 'good';
}

function gradeText(grade: string | undefined): string {
  if (grade && 'ABC'.includes(grade)) return `, grade ${grade}`;
  return grade === 'Z' || grade === 'P' ? ', grade pending' : '';
}

function labelOf(outcome: Outcome, action: string, score: number | undefined, grade: string | undefined): string {
  const points = score === undefined ? '' : `${score} ${score === 1 ? 'point' : 'points'}`;
  if (outcome === 'closed') return points ? `Closed, ${points}` : 'Closed';
  if (outcome === 'reopened') return points ? `Reopened, ${points}` : 'Reopened';
  if (points) return points + gradeText(grade);
  return /^no violations/i.test(action) ? 'No violations recorded' : 'Not scored';
}

const inspectionsOf = (rows: readonly Row[]) =>
  toInspections(rows, 'inspection_date', (row) => `${row.inspection_date ?? ''}|${row.inspection_type ?? ''}`, (group, first, id, date) => {
    const scored = group.find((row) => row.score !== undefined);
    const score = scored ? Number(scored.score) : undefined;
    const action = group.map((row) => row.action ?? '').find((text) => /closed|re-?opened/i.test(text)) ?? first.action ?? '';
    const outcome = outcomeOf(action, score);
    return {
      id,
      date,
      type: (first.inspection_type ?? 'Inspection').replace(' / ', ', ').replace(/, (\w)/, (_, letter: string) => `, ${letter.toLowerCase()}`),
      outcome,
      label: labelOf(outcome, action, score, group.find((row) => row.grade)?.grade),
      ...(score === undefined ? {} : { score }),
      violations: group.flatMap((row) => {
        if (!row.violation_description) return [];
        const severe = row.critical_flag === 'Critical';
        return [{ text: squash(row.violation_description), severe, ...(row.violation_code ? { code: row.violation_code } : {}), ...(severe ? { tag: 'Critical' } : {}) }];
      }),
    };
  });

export const parseNyc = (rows: readonly Row[]): Place[] =>
  toPlaces(rows, 'nyc', 'camis', 'inspection_date', (row) => titleCase(row.dba ?? ''), (row, group) => {
    const street = titleCase(`${row.building ?? ''} ${row.street ?? ''}`);
    const area = row.boro && row.boro !== '0' ? row.boro : undefined;
    return {
      address: [street, squash(`${area ?? ''} ${row.zipcode ?? ''}`)].filter(Boolean).join(', '),
      ...(area ? { area } : {}),
      ...(row.cuisine_description ? { kind: row.cuisine_description } : {}),
      inspections: inspectionsOf(group),
    };
  });

export const nyc = createCity({
  id: 'nyc',
  name: 'New York City',
  authority: 'NYC Health Department',
  covers: 'About the last 3 years, and only restaurants that are still active. The city removes a place once it goes out of business.',
  scoring: 'Points are added for violations, so lower is better. 0 to 13 is an A, 14 to 27 a B, 28 or more a C.',
  closing: 'The record says when the Health Department closed a place and when it reopened.',
  sourceUrl: 'https://data.cityofnewyork.us/d/43nn-pn8j',
  hasViolations: true,
  scale: { title: 'Violation points (lower is better)', lines: [{ value: B_STARTS, label: 'B starts at 14' }, { value: C_STARTS, label: 'C starts at 28' }] },
  source: { host: 'data.cityofnewyork.us', dataset: '43nn-pn8j' },
  idField: 'camis',
  idPattern: /^\d+$/,
  dateField: 'inspection_date',
  nameFields: ['dba'],
  addressFields: ['building', 'street'],
  briefColumns: ['dba', 'boro', 'building', 'street', 'zipcode', 'cuisine_description', 'action', 'score', 'grade', 'inspection_type'],
  detailColumns: ['violation_code', 'violation_description', 'critical_flag'],
  closureWhere: "(action like 'Establishment Closed%' OR action like '%re-closed%')",
  parse: parseNyc,
});
