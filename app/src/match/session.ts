// What the match screen shows and does, without the drawing. Adds to the rules:
// the pause after a visit, and the step from a won leg to the next one.

import {
  correctDart, legRules, playMatch, skipRest, suggestCheckout, throwDart, undo,
  type Dart, type Field, type LegResult, type Match,
} from '../game/index.ts';

export interface Session {
  match: Match;
  /** Index of the visit that has just ended, during the pause after it. */
  pause: number | null;
  /** "Next leg" was tapped, but the new leg has no darts yet. */
  nextLeg: boolean;
}

export interface Change {
  session: Session;
  /** Darts that would go, per player. If there are any, ask first. */
  removed: Removed[];
}

export interface Removed {
  player: number;
  fields: Field[];
}

export interface View {
  phase: 'throw' | 'pause' | 'won';
  /** Counted from 1. */
  legNumber: number;
  legsWon: number[];
  /** The player with the big number. */
  player: number;
  /** Score left per player. */
  remaining: number[];
  /** Index of the visit shown. Not in the leg yet before its first dart. */
  visit: number;
  darts: Dart[];
  dartsLeft: number;
  /** Set when the visit shown went bust. */
  bust: boolean;
  /** An earlier visit that lacks darts after a correction. */
  filling: boolean;
  checkout: Field[] | null;
  legWinner: number | null;
  matchWinner: number | null;
  canUndo: boolean;
}

export const openSession = (match: Match): Session => ({ match, pause: null, nextLeg: false });

export function view({ match, pause, nextLeg }: Session): View {
  const { settings } = match;
  const { current: leg, legsWon, winner: matchWinner } = playMatch(match);
  const rules = legRules(settings, match.legs.length);
  const base = {
    legNumber: match.legs.length,
    legsWon,
    remaining: leg.remaining,
    bust: false,
    filling: false,
    checkout: null,
    legWinner: leg.winner,
    matchWinner,
    canUndo: match.legs[0]!.visits.length > 0,
  };

  if (leg.winner !== null && nextLeg && matchWinner === null) {
    return {
      ...base,
      phase: 'throw',
      legNumber: match.legs.length + 1,
      player: rules.starter,
      remaining: Array<number>(rules.playerCount).fill(rules.start),
      visit: 0,
      darts: [],
      dartsLeft: 3,
      legWinner: null,
    };
  }
  if (leg.winner !== null || pause !== null) {
    const visit = leg.winner !== null ? leg.visits.length - 1 : pause!;
    const { player, darts, outcome } = leg.visits[visit]!;
    return { ...base, phase: leg.winner !== null ? 'won' : 'pause', player, visit, darts, dartsLeft: 0, bust: outcome === 'bust' };
  }
  const { player, visit, remaining, dartsLeft, filling } = leg.turn!;
  return {
    ...base,
    phase: 'throw',
    player,
    // While filling, the score is the one the missing darts are thrown at.
    remaining: leg.remaining.map((left, i) => (i === player ? remaining : left)),
    visit,
    darts: leg.visits[visit]?.darts ?? [],
    dartsLeft,
    filling,
    checkout: filling ? null : suggestCheckout(remaining, dartsLeft, settings.out),
  };
}

/** Enter one dart. Null when none can be thrown right now. */
export function enterDart(session: Session, dart: Dart): Change | null {
  const { phase, visit } = view(session);
  if (phase !== 'throw') return null;
  const { match } = throwDart(session.match, dart);
  return {
    session: { match, pause: pauseAt(match, visit), nextLeg: false },
    removed: session.nextLeg ? [] : removedDarts(session.match, match),
  };
}

/** Replace a dart in the last leg. A running pause goes on if its visit is still over. */
export function correct(session: Session, visit: number, dart: number, value: Dart): Change {
  const { match } = correctDart(session.match, visit, dart, value);
  return {
    session: {
      match,
      pause: session.pause === null ? null : pauseAt(match, session.pause),
      nextLeg: session.nextLeg && playMatch(match).current.winner !== null,
    },
    removed: removedDarts(session.match, match),
  };
}

/** Pause after a visit that has ended, unless the leg is won or an earlier visit lacks darts. */
function pauseAt(match: Match, visit: number): number | null {
  const { visits, turn } = playMatch(match).current;
  const ended = visits[visit] !== undefined && visits[visit].outcome !== 'open';
  return ended && turn && turn.visit > visit ? visit : null;
}

export function undoDart(session: Session): Session {
  const match = undo(session.match);
  // Without its first dart, a leg is ready to start again.
  return { match, pause: null, nextLeg: match.legs.length < session.match.legs.length };
}

export const notThrown = (session: Session): Session => openSession(skipRest(session.match));

/** "Next": end the pause, or go from a won leg to the next one. */
export function goOn(session: Session): Session {
  return { ...session, pause: null, nextLeg: view(session).phase === 'won' };
}

/** The darts of the last leg that are in `before` but not in `after`, per player. */
export function removedDarts(before: Match, after: Match): Removed[] {
  const old: LegResult = playMatch(before).current;
  const kept = after.legs.at(-1)!.visits;
  const removed: Removed[] = [];
  for (const [i, { player, darts }] of old.visits.entries()) {
    const fields = darts.slice(kept[i]?.darts.length ?? 0).map((d) => d.field);
    if (fields.length === 0) continue;
    const group = removed.find((r) => r.player === player);
    if (group) group.fields.push(...fields);
    else removed.push({ player, fields });
  }
  return removed;
}
