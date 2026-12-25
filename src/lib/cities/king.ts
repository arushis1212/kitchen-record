import { toInspections, toPlaces } from '../group';
import { sentenceCase, squash, titleCase } from '../text';
import type { Outcome, Place, Row, Violation } from '../types';
import { createCity } from './create';

const CLOSES_AT = 120;

function outcomeOf(rows: readonly Row[], row: Row): Outcome {
  if (rows.some((item) => item.inspection_closed_business === 'Yes')) return 'closed';
  if (row.inspection_result === 'Satisfactory') return 'good';
  return row.inspection_result === 'Unsatisfactory' ? 'caution' : 'none';
}

function violationOf(row: Row): Violation[] {
  if (!row.violation_description) return [];
  const match = /^(\d+)\s*-\s*(.*)$/s.exec(row.violation_description);
  const severe = row.violation_type === 'RED';
  return [{
    ...(match ? { code: match[1]! } : {}),
    text: squash(match?.[2] ?? row.violation_description),
    severe,
    tag: `${severe ? 'Red' : 'Blue'}, ${Number(row.violation_points ?? 0)} points`,
  }];
}

export const parseKing = (rows: readonly Row[]): Place[] =>
  toPlaces(rows, 'king', 'business_id', 'inspection_date', (row) => titleCase(row.name ?? ''), (newest, group) => ({
    address: [titleCase(newest.address ?? ''), squash(`${titleCase(newest.city ?? '')} ${newest.zip_code ?? ''}`)].filter(Boolean).join(', '),
    ...(newest.city ? { area: titleCase(newest.city) } : {}),
    ...(newest.classification ? { kind: newest.classification } : {}),
    inspections: toInspections(group, 'inspection_date', (row) => row.inspection_serial_num, (list, row, id, date) => {
      const outcome = outcomeOf(list, row);
      const score = row.inspection_score === undefined ? undefined : Number(row.inspection_score);
      const word = outcome === 'closed' ? 'Closed' : sentenceCase(row.inspection_result ?? 'No result recorded');
      return {
        id,
        date,
        type: row.inspection_type ?? 'Inspection',
        outcome,
        label: score === undefined ? word : `${word}, ${score} points`,
        ...(score === undefined || outcome === 'none' ? {} : { score }),
        violations: list.flatMap(violationOf),
      };
    }),
  }));

export const king = createCity({
  id: 'king',
  name: 'Seattle and King County',
  authority: 'Public Health, Seattle and King County',
  covers: 'January 2021 to now, for Seattle and the rest of King County.',
  scoring: 'Points are added for violations, so lower is better. Red violations are the ones most likely to make people sick. Blue ones are about upkeep.',
  closing: 'The record says when a visit closed the business. That happens at 90 red points or 120 in total, or for hazards such as sewage or no hot water.',
  sourceUrl: 'https://data.kingcounty.gov/d/r878-4sxa',
  hasViolations: true,
  violationNote: 'Each line names the rule that was not met.',
  scale: { title: 'Violation points (lower is better)', lines: [{ value: CLOSES_AT, label: 'Closes at 120' }] },
  source: { host: 'data.kingcounty.gov', dataset: 'r878-4sxa' },
  idField: 'business_id',
  idPattern: /^[\w-]+$/,
  dateField: 'inspection_date',
  nameFields: ['name'],
  addressFields: ['address'],
  briefColumns: ['name', 'address', 'city', 'zip_code', 'classification', 'inspection_serial_num', 'inspection_type', 'inspection_score', 'inspection_result', 'inspection_closed_business'],
  detailColumns: ['violation_type', 'violation_description', 'violation_points'],
  closureWhere: "inspection_closed_business='Yes'",
  parse: parseKing,
});
