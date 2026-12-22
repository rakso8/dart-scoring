// Which screen is open, kept after the # in the address. That works on GitHub
// Pages, and a reload comes back to the same screen.

import { useSyncExternalStore } from 'react';
import type { OutRule, StartScore } from '../game/index.ts';

export const paths = {
  home: '/',
  setup: '/new',
  match: '/match',
  result: '/result',
  matches: '/matches',
  /** `from`: the player whose screen it was opened from, to go back to. */
  pastMatch: (id: string, from?: string) => `/matches/${id}${from ? `/${from}` : ''}`,
  players: '/players',
  /** `kind`: the kind of game to show. Without it, the one played last. */
  player: (id: string, kind?: { start: StartScore; out: OutRule }) => `/players/${id}${kind ? `/${kind.start}/${kind.out}` : ''}`,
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
