import { today } from '../dates';
import { afterClosure } from '../history';
import { addressSearch, allOf, fetchRows, nameSearch, quote, type Source } from '../socrata';
import { collapse, searchTokens, streetKey } from '../text';
import type { City, Closure, Earlier, Place, Row } from '../types';

const MAX_PLACES = 40;
const MAX_NEIGHBOURS = 12;
const MAX_ROWS = 20_000;
const CLOSURE_ROWS = 150;

type About = Pick<City, 'id' | 'name' | 'authority' | 'covers' | 'scoring' | 'closing' | 'sourceUrl' | 'hasViolations' | 'violationNote' | 'scale'>;

export interface CityConfig extends About {
  readonly source: Source;
  readonly idField: string;
  /** What a real id looks like. Anything else is a broken link, not a query. */
  readonly idPattern: RegExp;
  readonly dateField: string;
  readonly nameFields: readonly string[];
  readonly addressFields: readonly string[];
  /** Columns needed to list a place. Leaves out long text. */
  readonly briefColumns: readonly string[];
  readonly detailColumns: readonly string[];
  readonly only?: string;
  readonly closureWhere?: string;
  readonly parse: (rows: readonly Row[]) => Place[];
  /** Adds records the main dataset no longer holds. */
  readonly earlier?: (place: Place, signal?: AbortSignal) => Promise<Earlier>;
}

/** Whole-word name matches come first, then the most recently inspected. */
export function rank(places: readonly Place[], tokens: readonly string[]): Place[] {
  const score = (place: Place): number => {
    const words = searchTokens(place.name);
    return tokens.filter((token) => words.includes(token)).length * 2 +
      (collapse(place.name).startsWith(collapse(tokens.join(''))) ? 1 : 0);
  };
  const last = (place: Place): string => place.inspections[0]?.date ?? '';
  return [...places].sort((a, b) => score(b) - score(a) || last(b).localeCompare(last(a)));
}

export function createCity(config: CityConfig): City {
  const { source, idField, dateField, parse } = config;
  const base = (): string => allOf(config.only, `${dateField} <= ${quote(`${today()}T23:59:59`)}`);
  const columns = (list: readonly string[]): string => [...new Set([idField, dateField, ...list])].join(',');

  const brief = async (ids: readonly string[], signal?: AbortSignal): Promise<Place[]> => {
    if (ids.length === 0) return [];
    return parse(await fetchRows(source, {
      select: columns(config.briefColumns),
      where: allOf(base(), `${idField} in (${ids.map(quote).join(',')})`),
      order: `${dateField} desc`,
      limit: MAX_ROWS,
    }, signal));
  };

  const closures = async (count: number, signal?: AbortSignal): Promise<Closure[]> => {
    const rows = await fetchRows(source, {
      select: columns([...config.briefColumns, ...config.detailColumns]),
      where: allOf(base(), config.closureWhere),
      order: `${dateField} desc,${idField}`,
      limit: CLOSURE_ROWS,
    }, signal);
    const latest = parse(rows)
      .flatMap((place) => (place.inspections[0] ? [{ place, closure: place.inspections[0] }] : []))
      .sort((a, b) => b.closure.date.localeCompare(a.closure.date))
      .slice(0, count);
    const full = new Map((await brief(latest.map(({ place }) => place.id), signal)).map((place) => [place.id, place]));
    return latest.map(({ place, closure }) => ({ place, closure, next: afterClosure(full.get(place.id)?.inspections ?? [], closure) }));
  };

  const find = async (where: string, limit: number, signal?: AbortSignal): Promise<Place[]> => {
    const matches = await fetchRows(source, {
      select: `${idField} as place_id,max(${dateField}) as last_seen`,
      where: allOf(base(), where),
      group: idField,
      order: 'last_seen desc',
      limit,
    }, signal);
    return brief(matches.flatMap((row) => row.place_id ?? []), signal);
  };

  return {
    ...config,
    async search(query, signal) {
      const tokens = searchTokens(query);
      if (tokens.length === 0) return [];
      return rank(await find(nameSearch([...config.nameFields, ...config.addressFields], tokens), MAX_PLACES, signal), tokens);
    },
    async place(id, signal) {
      if (!config.idPattern.test(id)) return null;
      const rows = await fetchRows(source, {
        select: columns([...config.briefColumns, ...config.detailColumns]),
        where: allOf(base(), `${idField}=${quote(id)}`),
        order: `${dateField} desc`,
        limit: MAX_ROWS,
      }, signal);
      return parse(rows)[0] ?? null;
    },
    async sameAddress(place, signal) {
      const key = streetKey(place.address);
      if (!key) return [];
      const found = await find(addressSearch(config.addressFields, key), MAX_NEIGHBOURS, signal);
      return found.filter((other) => other.id !== place.id && other.area === place.area && streetKey(other.address) === key);
    },
    earlier: config.earlier ?? null,
    recentClosures: config.closureWhere ? closures : null,
  };
}
