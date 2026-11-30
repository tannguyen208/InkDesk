// Hash routes of the Manual CMS window:
//   #/manuals            Manual List
//   #/manuals/:id        Manual Editor
//   #/manuals/:id/preview  Preview (same editor state, no reload)
//   #/documents/:id      Document Builder (features/document)
//   #/docprint/:id?o=…   Document Builder print view (browser PDF)
//   #/print/:jobId       PDF print view (hidden export window only)
import { useSyncExternalStore } from 'react';

export function parseRoute(hash) {
  const [path, query = ''] = String(hash || '').split('?');
  if (/^#\/?docprint\//.test(path))
    return { name: 'docprint', id: decodeURIComponent(path.replace(/^#\/?docprint\//, '')), query };
  const parts = path.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'print' && parts[1]) return { name: 'print', jobId: parts[1] };
  if (parts[0] === 'documents' && parts[1]) return { name: 'document', id: parts[1] };
  if (parts[0] === 'manuals' && parts[1])
    return { name: 'editor', id: parts[1], view: parts[2] === 'preview' ? 'preview' : 'edit' };
  return { name: 'list' };
}

export const hrefFor = (route) =>
  route.name === 'document'
    ? `#/documents/${encodeURIComponent(route.id)}`
    : route.name === 'editor'
      ? `#/manuals/${encodeURIComponent(route.id)}${route.view === 'preview' ? '/preview' : ''}`
      : '#/manuals';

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
