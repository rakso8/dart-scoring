// The darts for a hit map. Darts entered with the number keys have no position.

import { playMatch, type Dart, type Match, type Position } from '../game/index.ts';

const positions = (darts: Dart[]): Position[] => darts.flatMap(({ pos }) => pos ?? []);

export interface Hits {
  positions: Position[];
  /** Darts that can't be drawn. */
  without: number;
}

/** The darts of one player, or of everyone. */
export function hitsIn(match: Match, playerId: string | null): Hits {
  const { players } = match.settings;
  const darts = playMatch(match).legs.flatMap(({ visits }) =>
    visits.flatMap((visit) => (playerId === null || players[visit.player] === playerId ? visit.darts : [])),
  );
  const found = positions(darts);
  return { positions: found, without: darts.length - found.length };
}

export function hitsInAll(matches: Match[], playerId: string): Hits {
  const all = matches.map((match) => hitsIn(match, playerId));
  return { positions: all.flatMap((h) => h.positions), without: all.reduce((n, h) => n + h.without, 0) };
}

/**
 * During a match: every dart of the player so far, with the latest visit apart.
 * `visit` is the one on screen in the last leg, when it is this player's and has darts.
 */
export function liveHits(match: Match, player: number, visit?: number): { older: Position[]; latest: Position[] } {
  const { legs, current } = playMatch(match);
  const own = legs.flatMap((leg) => leg.visits).filter((v) => v.player === player && v.darts.length > 0);
  const latest = visit === undefined ? own.at(-1) : current.visits[visit];
  return {
    older: positions(own.filter((v) => v !== latest).flatMap((v) => v.darts)),
    latest: positions(latest?.darts ?? []),
  };
}
