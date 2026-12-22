// A match: legs, throwing, undo and correction. Every function returns a new
// match and leaves the old one untouched, so a change can be previewed first.

import type { Dart } from './field.ts';
import {
  playLeg,
  trimLeg,
  type Leg,
  type LegResult,
  type LegRules,
  type OutRule,
  type StartScore,
} from './leg.ts';

export const MAX_PLAYERS = 4;
export const MAX_LEGS = 10;

export interface MatchSettings {
  start: StartScore;
  out: OutRule;
  /** First to this many legs. */
  legsToWin: number;
  /** Player ids in throwing order. */
  players: string[];
}

export interface Match {
  settings: MatchSettings;
  /** At least one. The last one is the leg being played. */
  legs: Leg[];
}

export interface MatchResult {
  legs: LegResult[];
  /** The last leg. */
  current: LegResult;
  legsWon: number[];
  winner: number | null;
}

export interface Change {
  match: Match;
  /** Darts that had to go. If there are any, ask before saving the match. */
  removed: Dart[];
}

export function createMatch(settings: MatchSettings): Match {
  const { players, legsToWin } = settings;
  if (players.length < 1 || players.length > MAX_PLAYERS) throw new Error('A match has 1 to 4 players');
  if (new Set(players).size !== players.length) throw new Error('A player can only be in a match once');
  if (!Number.isInteger(legsToWin) || legsToWin < 1 || legsToWin > MAX_LEGS) {
    throw new Error('A match is first to 1 to 10 legs');
  }
  if (players.length === 1 && legsToWin !== 1) throw new Error('A solo match is one leg');
  return { settings: { ...settings, players: [...players] }, legs: [{ visits: [] }] };
}

/** Same settings, with the next player starting. */
export function rematch(match: Match): Match {
  const [first, ...rest] = match.settings.players;
  return createMatch({ ...match.settings, players: [...rest, first!] });
}

/** The starter moves one step every leg. */
export function legRules(settings: MatchSettings, legIndex: number): LegRules {
  const playerCount = settings.players.length;
  return { start: settings.start, out: settings.out, playerCount, starter: legIndex % playerCount };
}

export function playMatch(match: Match): MatchResult {
  const legs = match.legs.map((leg, i) => playLeg(leg, legRules(match.settings, i)));
  const legsWon = match.settings.players.map((_, p) => legs.filter((leg) => leg.winner === p).length);
  const winner = legsWon.findIndex((won) => won >= match.settings.legsToWin);
  return { legs, current: legs.at(-1)!, legsWon, winner: winner < 0 ? null : winner };
}

function changeLastLeg(match: Match, visits: Leg['visits']): Change {
  const last = match.legs.length - 1;
  const { leg, removed } = trimLeg({ visits }, legRules(match.settings, last));
  return { match: { ...match, legs: [...match.legs.slice(0, last), leg] }, removed };
}

/** The same, for a dart or mark in an earlier visit: undo must take that back first. */
function fillLastLeg(match: Match, visits: Leg['visits']): Change {
  const before = match.legs.at(-1)!;
  const { match: next, removed } = changeLastLeg(match, visits);
  const leg = { ...next.legs.at(-1)!, beforeFill: [...(before.beforeFill ?? []), before.visits] };
  return { match: { ...next, legs: [...next.legs.slice(0, -1), leg] }, removed };
}

/**
 * Add one dart where it belongs: the visit in progress, a visit that lacks
 * darts after a correction, or a new leg when the last one is won.
 */
export function throwDart(match: Match, dart: Dart): Change {
  const result = playMatch(match);
  if (result.winner !== null) throw new Error('The match is over');
  const { turn } = result.current;
  if (!turn) return changeLastLeg({ ...match, legs: [...match.legs, { visits: [] }] }, [{ darts: [dart] }]);
  const visits = [...match.legs.at(-1)!.visits];
  visits[turn.visit] = { darts: [...(visits[turn.visit]?.darts ?? []), dart] };
  return turn.filling ? fillLastLeg(match, visits) : changeLastLeg(match, visits);
}

/** Mark the rest of the unfinished visit as not thrown. */
export function skipRest(match: Match): Match {
  const { turn } = playMatch(match).current;
  const visits = [...match.legs.at(-1)!.visits];
  const visit = turn && visits[turn.visit];
  if (!visit) throw new Error('There is no unfinished visit');
  visits[turn.visit] = { ...visit, skipped: true };
  return (turn.filling ? fillLastLeg(match, visits) : changeLastLeg(match, visits)).match;
}

/** Remove the latest dart entered, or the "not thrown" mark if that came last. */
export function undo(match: Match): Match {
  const legs = [...match.legs];
  const fills = legs.at(-1)!.beforeFill;
  if (fills?.length) {
    legs[legs.length - 1] = { visits: fills.at(-1)!, beforeFill: fills.slice(0, -1) };
    return { ...match, legs };
  }
  // A leg only exists once it has a dart, except the first.
  const visits = [...legs.at(-1)!.visits];
  const visit = visits.pop();
  if (!visit) return match;
  const darts = visit.skipped ? visit.darts : visit.darts.slice(0, -1);
  if (darts.length > 0) visits.push({ darts });
  legs.pop();
  if (visits.length > 0 || legs.length === 0) legs.push({ visits });
  return { ...match, legs };
}

/** Replace a dart in the last leg. Earlier legs are locked. */
export function correctDart(match: Match, visitIndex: number, dartIndex: number, dart: Dart): Change {
  const visits = [...match.legs.at(-1)!.visits];
  const visit = visits[visitIndex];
  if (!visit?.darts[dartIndex]) throw new Error('There is no such dart');
  visits[visitIndex] = { ...visit, darts: visit.darts.with(dartIndex, dart) };
  return changeLastLeg(match, visits);
}
