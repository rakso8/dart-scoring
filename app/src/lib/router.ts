// Which screen is open, kept after the # in the address. That works on GitHub
// Pages, and a reload comes back to the same screen.

import { useSyncExternalStore } from 'react';

export const paths = {
  home: '/',
  setup: '/new',
  match: '/match',
  result: '/result',
  matches: '/matches',
  pastMatch: (id: string) => `/matches/${id}`,
  players: '/players',
  player: (id: string) => `/players/${id}`,
  backup: '/backup',
};

const read = () => location.hash.slice(1) || paths.home;

export function usePath(): string {
  return useSyncExternalStore(
    (listener) => {
      window.addEventListener('hashchange', listener);
      return () => window.removeEventListener('hashchange', listener);
    },
    read,
  );
}

/** `replace`: the back button skips the screen you leave. */
export function navigate(path: string, { replace = false } = {}) {
  if (replace) location.replace(`#${path}`);
  else location.hash = path;
}
