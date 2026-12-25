import { describe, expect, test } from 'vitest';
import { parseNyc } from '../../src/lib/cities/nyc';
import { parseChicago, parseChicagoViolations } from '../../src/lib/cities/chicago';
import { parseKing } from '../../src/lib/cities/king';
import { parseSf, parseSfCodes, parseSfMiddle, parseSfOld } from '../../src/lib/cities/sf';
import { parseAustin } from '../../src/lib/cities/austin';

const nyc = (over: Record<string, string>) => ({
  camis: '1', dba: "TARA'S MOMO", boro: 'Queens', building: '10', street: 'TEST AVENUE', zipcode: '11111',
  inspection_date: '2026-03-01T00:00:00.000', action: 'Violations were cited in the following area(s).',
  inspection_type: 'Cycle Inspection / Initial Inspection', ...over,
});

describe('New York', () => {
  test('joins one row per violation into one inspection', () => {
    const [place] = parseNyc([
      nyc({ score: '30', violation_code: '04L', violation_description: 'Mice.', critical_flag: 'Critical' }),
      nyc({ score: '30', violation_code: '10F', violation_description: 'Dirty floor.', critical_flag: 'Not Critical' }),
    ]);
    expect(place!.name).toBe("Tara's Momo");
    expect(place!.address).toBe('10 Test Avenue, Queens 11111');
    expect(place!.inspections).toHaveLength(1);
    expect(place!.inspections[0]).toMatchObject({ outcome: 'bad', score: 30 });
    expect(place!.inspections[0]!.violations.map((v) => v.severe)).toEqual([true, false]);
  });
  test('uses the 13 and 27 point limits', () => {
    const at = (score: string) => parseNyc([nyc({ score })])[0]!.inspections[0]!.outcome;
    expect([at('13'), at('14'), at('27'), at('28')]).toEqual(['good', 'caution', 'caution', 'bad']);
  });
  test('recognises closed, re-closed and re-opened', () => {
    const of = (action: string) => parseNyc([nyc({ score: '5', action })])[0]!.inspections[0]!.outcome;
    expect(of('Establishment Closed by DOHMH. Violations were cited')).toBe('closed');
    expect(of('Establishment re-closed by DOHMH.')).toBe('closed');
    expect(of('Establishment re-opened by DOHMH.')).toBe('reopened');
  });
  test('keeps places that are waiting for a first inspection', () => {
    const [place] = parseNyc([{ camis: '2', dba: 'NEW SPOT', inspection_date: '1900-01-01T00:00:00.000' }]);
    expect(place!.inspections).toEqual([]);
  });
  test('labels an unscored visit as unscored and explains grade letters', () => {
    expect(parseNyc([nyc({})])[0]!.inspections[0]).toMatchObject({ outcome: 'none', label: 'Not scored' });
    expect(parseNyc([nyc({ score: '20', grade: 'Z' })])[0]!.inspections[0]!.label).toBe('20 points, grade pending');
    expect(parseNyc([nyc({ score: '10', grade: 'A' })])[0]!.inspections[0]!.label).toBe('10 points, grade A');
  });
});

describe('Chicago', () => {
  const row = (over: Record<string, string>) => ({
    inspection_id: '9', license_: '77', dba_name: 'MOMO TEST KITCHEN', address: '1 W FAKE ST ', zip: '60600',
    inspection_date: '2026-01-01T00:00:00.000', inspection_type: 'Canvass', results: 'Fail', ...over,
  });
  test('keeps the city result as the label', () => {
    const outcomes = ['Pass', 'Pass w/ Conditions', 'Fail', 'Out of Business', 'No Entry']
      .map((results) => parseChicago([row({ results })])[0]!.inspections[0]!);
    expect(outcomes.map((i) => i.outcome)).toEqual(['good', 'caution', 'bad', 'gone', 'none']);
    expect(outcomes[1]!.label).toBe('Pass with conditions');
  });
  test('splits the violations text and flags priority items', () => {
    const list = parseChicagoViolations(
      '3. SOAP - Comments: NO SOAP. PRIORITY VIOLATION 7-38. | 55. FLOORS CLEAN - Comments: DIRTY FLOOR. | 10. SINKS - Comments: X. PRIORITY FOUNDATION VIOLATION. | 40. TOWELS',
    );
    expect(list.map((v) => v.severe)).toEqual([true, false, false, false]);
    expect(list[0]).toMatchObject({ code: '3', text: 'Soap', detail: 'No soap. Priority violation 7-38.' });
    expect(list[3]!.detail).toBeUndefined();
  });
  test('drops duplicate reports of the same inspection', () => {
    expect(parseChicago([row({}), row({})])[0]!.inspections).toHaveLength(1);
  });
});

describe('King County', () => {
  const row = (over: Record<string, string>) => ({
    business_id: 'PR1', inspection_serial_num: 'S1', name: 'MOMO VAN', address: '1 FAKE WAY', city: 'SEATTLE', zip_code: '98100',
    inspection_date: '2026-01-01T00:00:00.000', inspection_type: 'Return Inspection', inspection_score: '55.00',
    inspection_result: 'Unsatisfactory', inspection_closed_business: 'No', ...over,
  });
  test('reads the closed flag before the result', () => {
    expect(parseKing([row({ inspection_closed_business: 'Yes' })])[0]!.inspections[0]!.outcome).toBe('closed');
    expect(parseKing([row({})])[0]!.inspections[0]).toMatchObject({ outcome: 'caution', label: 'Unsatisfactory, 55 points' });
    expect(parseKing([row({ inspection_result: 'Satisfactory', inspection_score: '0.00' })])[0]!.inspections[0]!.outcome).toBe('good');
    expect(parseKing([row({ inspection_result: 'Complete' })])[0]!.inspections[0]!.outcome).toBe('none');
  });
  test('marks red violations as severe', () => {
    const [place] = parseKing([
      row({ violation_type: 'RED', violation_description: '2110 - Cold holding', violation_points: '10' }),
      row({ violation_type: 'BLUE', violation_description: '3100 - Labels', violation_points: '5' }),
    ]);
    expect(place!.inspections[0]!.violations).toEqual([
      { code: '2110', text: 'Cold holding', severe: true, tag: 'Red, 10 points' },
      { code: '3100', text: 'Labels', severe: false, tag: 'Blue, 5 points' },
    ]);
  });
});

describe('San Francisco', () => {
  test('separates codes from instructions', () => {
    const list = parseSfCodes('114002, 114002.1 - Cool food quickly. Use ice., 113977 - No smoking., 114130-114130.5, 114132 - Fix sink.');
    expect(list.map((v) => v.text)).toEqual(['Cool food quickly. Use ice.', 'No smoking.', 'Fix sink.']);
    expect(list[0]!.code).toBe('114002, 114002.1');
  });
  test('reads all three generations of the dataset', () => {
    const now = parseSf([{ permit_number: '5', dba: 'MOMO BAY', street_address_clean: '9   FAKE ST', inspection_date: '2025-02-01T00:00:00.000', facility_rating_status: 'Closure' }]);
    expect(now[0]).toMatchObject({ id: '5', address: '9 Fake St' });
    expect(now[0]!.inspections[0]!.outcome).toBe('closed');
    const middle = parseSfMiddle([
      { inspection_id: 'a', date: '2022-01-01T00:00:00.000', facility_status: 'CONDITIIONAL PASS', violation_observed: 'Major', description: 'Mice [ date violation corrected: 1/2/2022 ]' },
      { inspection_id: 'a', date: '2022-01-01T00:00:00.000', facility_status: 'CONDITIIONAL PASS', violation_observed: 'Minor', description: 'Dust' },
    ]);
    expect(middle).toHaveLength(1);
    expect(middle[0]).toMatchObject({ outcome: 'caution', label: 'Conditional pass' });
    expect(middle[0]!.violations.map((v) => v.severe)).toEqual([true, false]);
    const old = parseSfOld([{ inspection_id: 'b', inspection_date: '2018-01-01T00:00:00.000', inspection_score: '70', risk_category: 'High Risk', violation_description: 'Vermin' }]);
    expect(old[0]).toMatchObject({ outcome: 'bad', label: 'Score 70 out of 100' });
  });
});

describe('Austin', () => {
  const at = (score: string) => parseAustin([{
    facility_id: '3', restaurant_name: 'MOMO TRUCK', address: '1 Fake St Austin, TX 78700', inspectionid: score, score,
    inspection_date: '2026-01-01T00:00:00.000', process_description: 'Routine Inspection',
  }])[0]!.inspections[0]!;
  test('uses the colour bands the city publishes', () => {
    expect([at('90.0'), at('89.0'), at('70.0'), at('69.0')].map((i) => i.outcome)).toEqual(['good', 'caution', 'caution', 'bad']);
  });
  test('does not present a zero as a real score', () => {
    expect(at('0.000')).toMatchObject({ outcome: 'none', label: 'Recorded as 0' });
    expect(at('0.000').score).toBeUndefined();
  });
});
