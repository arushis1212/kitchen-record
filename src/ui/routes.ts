import { isIsoDate } from '../lib/dates';

export type Route =
  | { readonly view: 'home' }
  | { readonly view: 'search'; readonly query: string; readonly cityId: string | null }
  | { readonly view: 'place'; readonly cityId: string; readonly placeId: string; readonly ate: string | null }
  | { readonly view: 'missing' };

function decode(part: string): string | null {
  try {
    return decodeURIComponent(part);
  } catch {
    return null;
  }
}

export function parseRoute(hash: string): Route {
  const [path = '', search = ''] = hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(search);
  const parts = path.split('/').filter(Boolean).map(decode);
  if (parts.length === 0) return { view: 'home' };
  if (parts[0] === 'search') return { view: 'search', query: (params.get('q') ?? '').trim(), cityId: params.get('city') };
  const [, cityId, placeId] = parts;
  if (parts[0] === 'place' && cityId && placeId) {
    const ate = params.get('ate') ?? '';
    return { view: 'place', cityId, placeId, ate: isIsoDate(ate) ? ate : null };
  }
  return { view: 'missing' };
}

export function searchLink(query: string, cityId: string | null = null): string {
  return `#/search?${new URLSearchParams({ q: query, ...(cityId ? { city: cityId } : {}) })}`;
}

export function placeLink(cityId: string, placeId: string, ate: string | null = null): string {
  return `#/place/${encodeURIComponent(cityId)}/${encodeURIComponent(placeId)}${ate ? `?ate=${ate}` : ''}`;
}
