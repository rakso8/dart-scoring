// The ghost: the record leg replayed next to a solo match. Worked out from the
// saved record every time, so it follows undo and corrections by itself.

import { DARTS_PER_VISIT, playMatch, type Dart, type Match } from '../game/index.ts';
import { scoreAfter } from '../stats/records.ts';

export interface Ghost {
  /** Score left, the same one the comparison line uses. */
  remaining: number;
  /** Its latest visit so far. Null is a dart it never threw: after a bust, or marked "not thrown". */
  darts: (Dart | null)[];
  status: 'playing' | 'bust' | 'finished';
}

/** The ghost after as many counted darts as the player has: `race(...).darts`. */
export function ghostAt(record: Match, counted: number): Ghost {
  const remaining = scoreAfter(record, counted);
  // Between two visits it is still at the one that has just ended.
  const visit = playMatch(record).current.visits[Math.ceil(counted / DARTS_PER_VISIT) - 1];
  if (!visit) return { remaining, darts: [], status: counted > 0 ? 'finished' : 'playing' };
  const turns = ((counted - 1) % DARTS_PER_VISIT) + 1;
  const ended = turns >= visit.darts.length;
  if (ended && visit.outcome === 'won') return { remaining, darts: visit.darts, status: 'finished' };
  return {
    remaining,
    darts: Array.from({ length: turns }, (_, i) => visit.darts[i] ?? null),
    status: ended && visit.outcome === 'bust' ? 'bust' : 'playing',
  };
}
