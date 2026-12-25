import { toInspections, toPlaces } from '../group';
import { sentenceCase, squash, titleCase } from '../text';
import type { Outcome, Place, Row, Violation } from '../types';
import { createCity } from './create';

const RESULTS: Readonly<Record<string, { outcome: Outcome; label: string }>> = {
  Pass: { outcome: 'good', label: 'Pass' },
  'Pass w/ Conditions': { outcome: 'caution', label: 'Pass with conditions' },
  Fail: { outcome: 'bad', label: 'Fail' },
  'Out of Business': { outcome: 'gone', label: 'Out of business' },
};

/** The city packs every violation into one field: "3. TITLE - Comments: ... | 10. TITLE". */
export function parseChicagoViolations(text: string): Violation[] {
  return text.split(/\s\|\s(?=\d+\.)/).flatMap((part) => {
    const match = /^\s*(\d+)\.\s*(.*?)(?:\s+-\s+Comments:\s*(.*))?$/s.exec(part);
    if (!match?.[2]) return [];
    const detail = match[3] ? sentenceCase(match[3]) : '';
    const severe = /\b(priority|critical) violation\b/i.test(detail);
    return [{ code: match[1]!, text: sentenceCase(match[2]), severe, ...(detail ? { detail } : {}), ...(severe ? { tag: 'Priority' } : {}) }];
  });
}

export const parseChicago = (rows: readonly Row[]): Place[] =>
  toPlaces(rows, 'chicago', 'license_', 'inspection_date', (row) => titleCase(row.dba_name ?? ''), (newest, group) => ({
    address: [titleCase(newest.address ?? ''), squash(`Chicago ${newest.zip ?? ''}`)].filter(Boolean).join(', '),
    ...(newest.facility_type ? { kind: newest.facility_type } : {}),
    inspections: toInspections(group, 'inspection_date', (row) => row.inspection_id, (_, row, id, date) => ({
      id,
      date,
      type: row.inspection_type ?? 'Inspection',
      ...(RESULTS[row.results ?? ''] ?? { outcome: 'none' as const, label: sentenceCase(row.results ?? 'No result recorded') }),
      violations: row.violations ? parseChicagoViolations(row.violations) : [],
    })),
  }));

export const chicago = createCity({
  id: 'chicago',
  name: 'Chicago',
  authority: 'Chicago Department of Public Health',
  covers: 'January 2010 to now, including places that have since closed for good.',
  scoring: 'There is no number. A visit ends in Pass, Pass with conditions or Fail.',
  closing: 'The data does not say when a place was shut. A Fail is not the same as a closure.',
  sourceUrl: 'https://data.cityofchicago.org/d/4ijn-s7e5',
  hasViolations: true,
  violationNote: 'Each line names the rule that was not met.',
  source: { host: 'data.cityofchicago.org', dataset: '4ijn-s7e5' },
  idField: 'license_',
  idPattern: /^\d+$/,
  dateField: 'inspection_date',
  nameFields: ['dba_name', 'aka_name'],
  addressFields: ['address'],
  briefColumns: ['inspection_id', 'dba_name', 'address', 'zip', 'facility_type', 'inspection_type', 'results'],
  detailColumns: ['violations'],
  // Unlicensed vendors all share licence 0, so they cannot be told apart.
  only: "license_ != '0'",
  parse: parseChicago,
});
