import { toIsoDate } from './dates';
import { newestFirst } from './history';
import { collapse } from './text';
import type { Inspection, Place, Row } from './types';

export function groupBy<T>(items: readonly T[], key: (item: T) => string | undefined): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item);
    if (name) groups.set(name, [...(groups.get(name) ?? []), item]);
  }
  return groups;
}

/** Turns the rows of each inspection into one record, skipping rows without a usable date. */
export function toInspections(
  rows: readonly Row[],
  dateField: string,
  key: (row: Row) => string | undefined,
  build: (rows: readonly Row[], first: Row, id: string, date: string) => Inspection,
): Inspection[] {
  const built = [...groupBy(rows, key)].flatMap(([id, group]) => {
    const first = group[0]!;
    const date = toIsoDate(first[dateField]);
    return date && date > '1901' ? [build(group, first, id, date)] : [];
  });
  return newestFirst(built);
}

interface PlaceFields extends Omit<Place, 'cityId' | 'id' | 'otherNames' | 'name'> {
  readonly name: string;
}

/** One place per id. The newest row decides the current name. */
export function toPlaces(
  rows: readonly Row[],
  cityId: string,
  idField: string,
  dateField: string,
  nameOf: (row: Row) => string,
  build: (newest: Row, rows: readonly Row[], id: string) => Omit<PlaceFields, 'name'>,
): Place[] {
  return [...groupBy(rows, (row) => row[idField])].map(([id, group]) => {
    const sorted = [...group].sort((a, b) => (b[dateField] ?? '').localeCompare(a[dateField] ?? ''));
    const newest = sorted[0]!;
    const names = new Map(sorted.map(nameOf).filter(Boolean).reverse().map((name) => [collapse(name), name]));
    const name = nameOf(newest) || 'Name not recorded';
    names.delete(collapse(name));
    return { cityId, id, name, otherNames: [...names.values()], ...build(newest, group, id) };
  });
}
