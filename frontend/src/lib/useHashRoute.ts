import { useEffect, useState } from 'react';

export type Route = 'home' | 'museum' | 'copilot' | 'admin';

/** `/admin/logs` is the URL the défi names: it reaches the app as a path, not a hash. */
const ADMIN_PATH = /^\/admin(\/|$)/;

export function parseRoute(hash: string, pathname = '/'): Route {
  if (ADMIN_PATH.test(pathname)) return 'admin';
  const path = hash.replace(/^#\/?/, '');
  if (path.startsWith('admin')) return 'admin';
  if (path.startsWith('museum')) return 'museum';
  if (path.startsWith('copilot')) return 'copilot';
  return 'home';
}

export function navigate(route: Route): void {
  window.location.hash = route === 'home' ? '#/' : `#/${route}`;
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash, window.location.pathname));
  useEffect(() => {
    const onHash = () => setRoute(parseRoute(window.location.hash, window.location.pathname));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return route;
}
