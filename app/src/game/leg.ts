// One leg: from the darts thrown to scores, busts and whose turn it is.
// Only darts are stored. Everything else is worked out here, so correcting a
// dart is just changing it and calculating again.

import { fieldValue, isDouble, type Dart } from './field.ts';

export type StartScore = 501 | 301;
export type OutRule = 'single' | 'double';

export const DARTS_PER_VISIT = 3;

export interface LegRules {
  start: StartScore;
  out: OutRule;
  playerCount: number;
  /** Index of the player who throws first in this leg. */
  starter: number;
}

export interface Visit {
  darts: Dart[];
  /** The rest of the visit was marked "not thrown". */
  skipped?: boolean;
}

/** Visits in throwing order. Visit n belongs to player (starter + n) % playerCount. */
export interface Leg {
  visits: Visit[];
  /**
   * For undo: the visits as they were before each dart or "not thrown" mark
   * that was put in an earlier visit. Gone once someone throws in turn again.
   */
  beforeFill?: Visit[][];
}

export type Outcome = 'open' | 'done' | 'bust' | 'won';

export interface VisitResult {
  player: number;
  darts: Dart[];
  /** Score left before the visit. */
  before: number;
  /** Score left after it. The same as `before` after a bust. */
  after: number;
  outcome: Outcome;
  /** Darts for averages: 3, except in a winning or open visit. */
  countedDarts: number;
}

export interface Turn {
  player: number;
  /** Index of the visit the next dart goes into. */
  visit: number;
  remaining: number;
  dartsLeft: number;
  /** True when an earlier visit lacks darts after a correction. */
  filling: boolean;
}

export interface LegResult {
  visits: VisitResult[];
  /** Score left per player, including the visit in progress. */
  remaining: number[];
  winner: number | null;
  /** Null when the leg is won. */
  turn: Turn | null;
}

export type DartEffect = 'score' | 'bust' | 'win';

/** What one dart does to a score. This is the whole bust rule. */
export function dartEffect(remaining: number, dart: Dart, out: OutRule): DartEffect {
  const left = remaining - fieldValue(dart.field);
  if (left < 0) return 'bust';
  if (left === 0) return out === 'single' || isDouble(dart.field) ? 'win' : 'bust';
  if (left === 1 && out === 'double') return 'bust';
  return 'score';
}

function playVisit(player: number, visit: Visit, before: number, out: OutRule): VisitResult {
  let left = before;
  let thrown = 0;
  for (const dart of visit.darts) {
    thrown++;
    const effect = dartEffect(left, dart, out);
    if (effect === 'score') {
      left -= fieldValue(dart.field);
      continue;
    }
    const darts = visit.darts.slice(0, thrown);
    return effect === 'win'
      ? { player, darts, before, after: 0, outcome: 'won', countedDarts: thrown }
      : { player, darts, before, after: before, outcome: 'bust', countedDarts: DARTS_PER_VISIT };
  }
  const done = visit.skipped === true || thrown === DARTS_PER_VISIT;
  return {
    player,
    darts: visit.darts,
    before,
    after: left,
    outcome: done ? 'done' : 'open',
    countedDarts: done ? DARTS_PER_VISIT : thrown,
  };
}

export function playLeg(leg: Leg, rules: LegRules): LegResult {
  const remaining = Array<number>(rules.playerCount).fill(rules.start);
  const visits: VisitResult[] = [];
  let turn: Turn | null = null;
  let winner: number | null = null;

  for (const [i, visit] of leg.visits.entries()) {
    const player = (rules.starter + i) % rules.playerCount;
    const result = playVisit(player, visit, remaining[player]!, rules.out);
    visits.push(result);
    remaining[player] = result.after;
    if (result.outcome === 'won') {
      winner = player;
      break;
    }
    // The earliest unfinished visit is the one to throw in.
    if (result.outcome === 'open' && !turn) {
      turn = {
        player,
        visit: i,
        remaining: result.after,
        dartsLeft: DARTS_PER_VISIT - result.darts.length,
        filling: i < leg.visits.length - 1,
      };
    }
  }

  // A win counts only once every visit before it is complete.
  if (turn) return { visits, remaining, winner: null, turn };
  if (winner !== null) return { visits, remaining, winner, turn: null };
  const player = (rules.starter + leg.visits.length) % rules.playerCount;
  turn = {
    player,
    visit: leg.visits.length,
    remaining: remaining[player]!,
    dartsLeft: DARTS_PER_VISIT,
    filling: false,
  };
  return { visits, remaining, winner: null, turn };
}

/**
 * Drop darts that can no longer have been thrown, because a visit now ends
 * earlier or the leg is now won earlier. Returns them so the app can ask first.
 */
export function trimLeg(leg: Leg, rules: LegRules): { leg: Leg; removed: Dart[] } {
  const { visits } = playLeg(leg, rules);
  const removed: Dart[] = [];
  const kept: Visit[] = [];
  for (const [i, visit] of leg.visits.entries()) {
    const result = visits[i];
    removed.push(...visit.darts.slice(result?.darts.length ?? 0));
    if (!result) continue;
    // "Not thrown" means nothing in a visit that is now bust or won.
    const skipped = visit.skipped === true && result.outcome === 'done';
    kept.push(skipped ? { darts: result.darts, skipped } : { darts: result.darts });
  }
  return { leg: { visits: kept }, removed };
}
