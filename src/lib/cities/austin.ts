import { toInspections, toPlaces } from '../group';
import { titleCase } from '../text';
import type { Outcome, Place, Row } from '../types';
import { createCity } from './create';

const GREEN_FROM = 90;
const YELLOW_FROM = 70;

function resultOf(raw: string | undefined): { outcome: Outcome; label: string; score?: number } {
  const score = Number(raw);
  if (raw === undefined || Number.isNaN(score)) return { outcome: 'none', label: 'Not scored' };
  // Zeros sit on tea and coffee suppliers, next to real scores of 55 and up.
  if (score === 0) return { outcome: 'none', label: 'Recorded as 0' };
  const outcome = score >= GREEN_FROM ? 'good' : score >= YELLOW_FROM ? 'caution' : 'bad';
  return { outcome, label: `Score ${score} out of 100`, score };
}

export const parseAustin = (rows: readonly Row[]): Place[] =>
  toPlaces(rows, 'austin', 'facility_id', 'inspection_date', (row) => titleCase(row.restaurant_name ?? ''), (newest, group) => ({
    address: titleCase(newest.address ?? ''),
    inspections: toInspections(group, 'inspection_date', (row) => row.inspectionid, (_, row, id, date) => ({
      id,
      date,
      type: row.process_description ?? 'Inspection',
      ...resultOf(row.score),
      violations: [],
    })),
  }));

export const austin = createCity({
  id: 'austin',
  name: 'Austin',
  authority: 'Austin Public Health',
  covers: 'The last 3 years.',
  scoring: 'A score out of 100 where higher is better. The city marks 90 and up green, 70 to 89 yellow, and under 70 red.',
  closing: 'The data does not say when a place was shut, and it does not list the violations.',
  sourceUrl: 'https://data.austintexas.gov/d/ecmv-9xxi',
  hasViolations: false,
  scale: { title: 'Score out of 100 (higher is better)', max: 100, lines: [{ value: GREEN_FROM, label: 'Green from 90' }, { value: YELLOW_FROM, label: 'Red below 70' }] },
  source: { host: 'data.austintexas.gov', dataset: 'ecmv-9xxi' },
  idField: 'facility_id',
  idPattern: /^\d+$/,
  dateField: 'inspection_date',
  nameFields: ['restaurant_name'],
  addressFields: ['address'],
  briefColumns: ['restaurant_name', 'address', 'inspectionid', 'process_description', 'score'],
  detailColumns: [],
  parse: parseAustin,
});
