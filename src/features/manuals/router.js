// Hash routes of the Manual CMS window:
//   #/manuals            Manual List
//   #/manuals/:id        Manual Editor
import { useSyncExternalStore } from 'react';

export function parseRoute(hash) {
  const parts = String(hash || '')
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map(decodeURIComponent);
  if (parts[0] === 'manuals' && parts[1]) return { name: 'editor', id: parts[1] };
  return { name: 'list' };
}

export const hrefFor = (route) =>
  route.name === 'editor' ? `#/manuals/${encodeURIComponent(route.id)}` : '#/manuals';

export function navigate(route) {
  location.hash = hrefFor(route);
}

const subscribe = (listener) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};
const getHash = () => location.hash;

export function useRoute() {
  return parseRoute(useSyncExternalStore(subscribe, getHash, getHash));
}
