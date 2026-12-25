import { describe, expect, test } from 'vitest';
import { aroundVisit, currentStatus, summarise } from '../../src/lib/history';
import type { Inspection, Outcome } from '../../src/lib/types';

const at = (date: string, outcome: Outcome): Inspection => ({ id: date + outcome, date, type: 'Routine', outcome, label: outcome, violations: [] });

describe('around a visit', () => {
  const list = [at('2026-01-10', 'closed'), at('2025-06-01', 'good')];
  test('finds the inspection before and after the meal', () => {
    const visit = aroundVisit(list, '2026-01-07');
    expect(visit.before?.date).toBe('2025-06-01');
    expect(visit.after?.date).toBe('2026-01-10');
    expect(visit.daysAfter).toBe(3);
  });
  test('says outright when a closure followed', () => {
    expect(aroundVisit(list, '2026-01-07').sentence).toBe('3 days after you ate here, inspectors closed it.');
    expect(aroundVisit(list, '2026-01-09').sentence).toBe('1 day after you ate here, inspectors closed it.');
  });
  test('treats an inspection on the same day as its own case', () => {
    expect(aroundVisit(list, '2026-01-10').sentence).toBe('Inspectors closed it the day you ate here.');
  });
  test('says when it was already closed', () => {
    expect(aroundVisit(list, '2026-01-12').sentence).toMatch(/closed it 2 days before/);
  });
  test('handles a quiet history and an empty one', () => {
    expect(aroundVisit([at('2025-06-01', 'good')], '2025-06-11').sentence).toMatch(/last rated inspection was 10 days before/);
    expect(aroundVisit([at('2025-06-01', 'good')], '2025-05-01').sentence).toMatch(/first rated inspection on record came 31 days after/);
    expect(aroundVisit([], '2025-05-01').sentence).toMatch(/no inspections/i);
  });
  test('looks past visits where nothing was judged', () => {
    const visit = aroundVisit([at('2026-01-08', 'none'), ...list], '2026-01-07');
    expect(visit.after?.outcome).toBe('closed');
  });
});

describe('status and summary', () => {
  test('reports the newest judged inspection', () => {
    expect(currentStatus([at('2026-02-01', 'none'), at('2026-01-01', 'bad')])?.outcome).toBe('bad');
    expect(currentStatus([])).toBeNull();
  });
  test('counts closures and the span of the record', () => {
    expect(summarise([at('2026-02-01', 'reopened'), at('2026-01-01', 'closed'), at('2024-01-01', 'good')]))
      .toEqual({ total: 3, closures: 1, failures: 0, first: '2024-01-01', last: '2026-02-01' });
  });
});
