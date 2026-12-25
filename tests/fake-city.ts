/** Made-up New York rows, shaped like the city's own. */
const base = {
  camis: '900', dba: "TARA'S MOMO", boro: 'Queens', building: '10', street: 'TEST AVENUE', zipcode: '11111', cuisine_description: 'Tibetan',
};
const visit = (date: string, action: string, score: string, extra: Record<string, string> = {}) => ({
  ...base, inspection_date: `${date}T00:00:00.000`, action, score, inspection_type: 'Cycle Inspection / Initial Inspection', ...extra,
});
const CITED = 'Violations were cited in the following area(s).';

export const ROWS = [
  visit('2026-03-20', 'Establishment re-opened by DOHMH.', '5', { inspection_type: 'Cycle Inspection / Reopening Inspection' }),
  visit('2026-03-10', 'Establishment Closed by DOHMH.', '61', { violation_code: '04L', violation_description: 'Mice <b>seen</b> in the kitchen.', critical_flag: 'Critical' }),
  visit('2026-03-10', 'Establishment Closed by DOHMH.', '61', { violation_code: '10F', violation_description: 'Floor not clean.', critical_flag: 'Not Critical' }),
  visit('2025-02-01', CITED, '12', { grade: 'A' }),
];

/** Answers like a Socrata service. Only New York knows the restaurant. */
export function answer(address: string): unknown {
  const url = new URL(address);
  if (url.hostname !== 'data.cityofnewyork.us') return [];
  const where = url.searchParams.get('$where') ?? '';
  if (url.searchParams.get('$group')) return where.includes("like '10%TEST%'") || where.includes('%MOMO%') ? [{ place_id: '900' }] : [];
  if (where.includes("action like 'Establishment Closed%'")) return ROWS.filter((row) => row.action.includes('Closed'));
  return where.includes("'900'") ? ROWS : [];
}
