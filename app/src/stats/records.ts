// Solo records, worked out from the saved matches every time they are shown.
// The rules are in SPEC.md, section 7.

import type { SavedMatch } from '../db/db.ts';
import { DARTS_PER_VISIT, fewestDarts, fieldValue, playMatch, type Match } from '../game/index.ts';
import { matchStats, type GameFilter } from './stats.ts';

export type RecordKind = 'darts' | 'firstNine' | 'checkout' | 'ton80s';
/** In the order they are shown. The first is the main record. */
export const RECORD_KINDS: RecordKind[] = ['darts', 'firstNine', 'checkout', 'ton80s'];

export interface Held {
  value: number;
  /** The match that holds the record. */
  match: SavedMatch;
}
/** Null when nobody has set it. No 180s at all is not a record. */
export type SoloRecords = Record<RecordKind, Held | null>;

/** What a finished solo match is worth for each record. */
function valuesOf(match: Match): Record<RecordKind, number | null> {
  const stats = matchStats(match, 0);
  return { darts: stats.bestLeg, firstNine: stats.firstNine, checkout: stats.highestCheckout, ton80s: stats.ton80s || null };
}

const beats = (kind: RecordKind, value: number, old: number) => (kind === 'darts' ? value < old : value > old);

/** One player's records for one kind of game. On a tie the older match keeps the record. */
export function soloRecords(matches: SavedMatch[], playerId: string, { start, out }: GameFilter): SoloRecords {
  const records: SoloRecords = { darts: null, firstNine: null, checkout: null, ton80s: null };
  const counted = matches
    .filter(({ status, deleted, match: { settings: s } }) =>
      status === 'finished' && !deleted && s.players.length === 1 && s.players[0] === playerId && s.start === start && s.out === out)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const match of counted) {
    const values = valuesOf(match.match);
    for (const kind of RECORD_KINDS) {
      const value = values[kind];
      const old = records[kind];
      if (value !== null && (!old || beats(kind, value, old.value))) records[kind] = { value, match };
    }
  }
  return records;
}

export interface NewRecord {
  kind: RecordKind;
  value: number;
  /** The record before. The same as `value` when equalled, null when there was none. */
  previous: number | null;
}

/** The records a solo match that has been won broke or equalled. */
export function newRecords(match: Match, before: SoloRecords): NewRecord[] {
  const values = valuesOf(match);
  return RECORD_KINDS.flatMap((kind) => {
    const value = values[kind];
    const previous = before[kind]?.value ?? null;
    if (value === null || (previous !== null && value !== previous && !beats(kind, value, previous))) return [];
    return [{ kind, value, previous }];
  });
}

/**
 * Score left in a solo match after this many counted darts, following it dart by dart.
 * A bust shows on the dart that caused it, and darts that were not thrown score 0.
 */
export function scoreAfter(match: Match, counted: number): number {
  let left: number = match.settings.start;
  for (const { darts, before, after } of playMatch(match).current.visits) {
    if (counted <= 0) break;
    left = counted >= darts.length ? after : before - darts.slice(0, counted).reduce((sum, d) => sum + fieldValue(d.field), 0);
    counted -= DARTS_PER_VISIT;
  }
  return left;
}

export interface Race {
  /** Counted darts so far. */
  darts: number;
  /** Points ahead of the record leg after as many darts. Below 0 is behind. */
  ahead: number;
  /** A perfect finish from here would still equal the record. */
  reachable: boolean;
}

/** A solo match against the record leg, at the score on the screen. */
export function race(match: Match, record: Held): Race {
  const { visits, turn } = playMatch(match).current;
  // While an earlier visit lacks darts, the screen is back at that visit.
  const done = visits.slice(0, turn?.visit).reduce((sum, v) => sum + v.countedDarts, 0);
  const darts = done + (turn ? DARTS_PER_VISIT - turn.dartsLeft : 0);
  const left = turn ? turn.remaining : 0;
  return {
    darts,
    ahead: scoreAfter(record.match.match, darts) - left,
    reachable: darts + fewestDarts(left, match.settings.out) <= record.value,
  };
}
