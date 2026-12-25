import { CITIES } from '../lib/cities';
import { h } from './dom';
import { searchLink } from './routes';

export function searchForm(query: string, cityId: string | null, id: string): HTMLFormElement {
  const input = h('input', { id: `${id}-q`, name: 'q', type: 'search', placeholder: 'Restaurant name, street, or both', autocomplete: 'off', required: true, maxlength: 80 });
  input.value = query;
  const select = h('select', { id: `${id}-city`, name: 'city' },
    h('option', { value: '' }, 'All cities'),
    ...CITIES.map((city) => h('option', { value: city.id }, city.name)));
  select.value = cityId ?? '';
  return h('form', {
    class: 'search', role: 'search',
    onsubmit: (event) => {
      event.preventDefault();
      if (input.value.trim()) location.hash = searchLink(input.value.trim(), select.value || null);
    },
  },
  h('label', { for: input.id, class: 'sr' }, 'Restaurant name or street'), input,
  h('label', { for: select.id, class: 'sr' }, 'City'), select,
  h('button', { type: 'submit' }, 'Search'));
}

export const brand = (): HTMLElement => h('a', { href: '#/', class: 'brand' }, 'Kitchen Record');

export const topBar = (query: string, cityId: string | null): HTMLElement =>
  h('header', { class: 'top' }, brand(), searchForm(query, cityId, 'top'));

export const notice = (message: string, retry?: () => void): HTMLElement =>
  h('p', { class: 'notice', role: 'alert' }, message, retry ? h('button', { type: 'button', onclick: retry }, 'Try again') : null);

export const messageOf = (error: unknown): string =>
  error instanceof Error && error.name === 'SourceError' ? error.message : 'Something went wrong on this page.';

export const isAbort = (error: unknown): boolean => (error as { name?: string } | null)?.name === 'AbortError';
