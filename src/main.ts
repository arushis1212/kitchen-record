import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './styles/base.css';
import './styles/record.css';
import { h } from './ui/dom';
import { homeView } from './ui/home';
import { placeView } from './ui/place';
import { resultsView } from './ui/results';
import { parseRoute, type Route } from './ui/routes';
import { topBar } from './ui/shell';

let current = new AbortController();

function viewFor(route: Route, signal: AbortSignal): { title: string; node: HTMLElement } {
  switch (route.view) {
    case 'home': return { title: 'Kitchen Record', node: homeView(signal) };
    case 'search': return { title: `${route.query || 'Search'} | Kitchen Record`, node: resultsView(route.query, route.cityId, signal) };
    case 'place': return { title: 'Loading | Kitchen Record', node: placeView(route.cityId, route.placeId, route.ate, signal) };
    case 'missing': return {
      title: 'Not found | Kitchen Record',
      node: h('div', {}, topBar('', null), h('div', { class: 'band' }, h('h1', { tabindex: -1 }, 'There is no page here'), h('p', {}, 'Search for a restaurant above, or ', h('a', { href: '#/' }, 'go to the start'), '.'))),
    };
  }
}

function render(isFirst: boolean): void {
  current.abort();
  current = new AbortController();
  const { title, node } = viewFor(parseRoute(location.hash), current.signal);
  document.title = title;
  document.querySelector('#app')!.replaceChildren(node);
  if (isFirst) return;
  window.scrollTo(0, 0);
  node.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
}

window.addEventListener('hashchange', () => render(false));
render(true);
