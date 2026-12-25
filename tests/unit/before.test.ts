import { describe, expect, test } from 'vitest';
import { beforeYouGo, closedLately, repeatProblems } from '../../src/lib/before';
import type { Inspection, Outcome, Violation } from '../../src/lib/types';

const NOW = '2026-12-25';
const at = (date: string, outcome: Outcome, violations: Violation[] = []): Inspection => ({ id: date + outcome, date, type: 'Routine', outcome, label: outcome, violations });
const cited = (code: string, text: string, severe = true): Violation => ({ code, text, severe });

describe('what to know before you go', () => {
  test('leads with a closure that has no reopening', () => {
    expect(beforeYouGo([at('2026-12-20', 'closed'), at('2026-01-01', 'good')], NOW)).toBe('Inspectors closed it on Dec 20, 2026. No reopening is on record.');
  });
  test('a good result does not hide a closure from the last two years', () => {
    expect(beforeYouGo([at('2026-10-01', 'good'), at('2025-06-01', 'closed')], NOW)).toBe('Its latest inspection went well, but inspectors closed it on Jun 1, 2025.');
    expect(beforeYouGo([at('2026-10-01', 'good'), at('2023-06-01', 'closed')], NOW)).toBe('Its latest inspection went well.');
  });
  test('says when a closed place was allowed to reopen', () => {
    expect(beforeYouGo([at('2026-12-15', 'reopened'), at('2026-12-04', 'closed')], NOW)).toBe('Inspectors closed it on Dec 4, 2026 and let it reopen on Dec 15, 2026.');
    expect(beforeYouGo([at('2026-12-15', 'reopened')], NOW)).toBe('Inspectors let it reopen on Dec 15, 2026.');
  });
  test('is plain about problems, places that are gone, and missing results', () => {
    expect(beforeYouGo([at('2026-10-01', 'caution')], NOW)).toBe('Inspectors found some problems last time.');
    expect(beforeYouGo([at('2026-10-01', 'bad'), at('2025-06-01', 'closed')], NOW)).toBe('Its latest inspection went badly, and inspectors closed it on Jun 1, 2025.');
    expect(beforeYouGo([at('2026-10-01', 'gone')], NOW)).toBe('The city lists it as out of business.');
    expect(beforeYouGo([at('2026-10-01', 'none')], NOW)).toBe('No inspection result to go on yet.');
  });
  test('warns when the latest result is old', () => {
    expect(beforeYouGo([at('2025-03-01', 'good')], NOW)).toBe('Its latest inspection went well. That was over a year ago, so things may have changed.');
    expect(beforeYouGo([at('2024-04-05', 'closed')], NOW)).toBe('Inspectors closed it on Apr 5, 2024. No reopening is on record. That was over 2 years ago, so things may have changed.');
  });
  test('finds the last closure within two years', () => {
    expect(closedLately([at('2026-10-01', 'good'), at('2025-06-01', 'closed')], NOW)?.date).toBe('2025-06-01');
    expect(closedLately([at('2023-06-01', 'closed')], NOW)).toBeNull();
  });
});

describe('problems that keep coming up', () => {
  const mice = cited('04L', 'Mice in the kitchen. More detail follows.');
  test('counts inspections, not citations, and keeps the first sentence', () => {
    const list = [at('2026-10-01', 'bad', [mice, mice]), at('2026-05-01', 'good'), at('2026-01-01', 'bad', [mice]), at('2025-12-01', 'none', [mice])];
    expect(repeatProblems(list)).toEqual({ outOf: 3, problems: [{ code: '04L', text: 'Mice in the kitchen.', count: 2 }] });
  });
  test('leaves out one-off and minor items', () => {
    const floor = cited('10F', 'Floor', false);
    expect(repeatProblems([at('2026-10-01', 'bad', [mice, floor]), at('2026-05-01', 'bad', [floor])]).problems).toEqual([]);
  });
  test('uses every item when the city does not mark any as serious', () => {
    const floor = cited('10F', 'Floor', false);
    expect(repeatProblems([at('2026-10-01', 'bad', [floor]), at('2026-05-01', 'bad', [floor])]).problems[0]).toMatchObject({ count: 2 });
  });
  test('only looks at the last five rated inspections', () => {
    const quiet = ['2026-06-01', '2026-05-01', '2026-04-01', '2026-03-01'].map((date) => at(date, 'good'));
    expect(repeatProblems([at('2026-10-01', 'bad', [mice]), ...quiet, at('2025-01-01', 'bad', [mice])]).problems).toEqual([]);
  });
});
