import { describe, expect, test } from 'vitest';
import type { SavedMatch } from '../db/db.ts';
import { correctDart, createMatch, playMatch, skipRest, suggestCheckout, type Field, type Match } from '../game/index.ts';
import { play } from '../game/testing.ts';
import { race, soloRecords } from '../stats/records.ts';
import { ghostAt } from './ghost.ts';
import { correct, enterDart, goOn, notThrown, openSession, undoDart, view, type Session } from './session.ts';

const solo = (): Match => createMatch({ start: 301, out: 'double', legsToWin: 1, players: ['ann'] });

/** The ghost after 0, 1, 2... darts, as "score: darts status". */
const replay = (record: Match, from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const { remaining, darts, status } = ghostAt(record, from + i);
    return `${remaining}: ${darts.map((d) => d?.field ?? '-').join(' ')}${status === 'playing' ? '' : ` ${status}`}`;
  });

describe('the ghost, dart by dart', () => {
  test('one dart for each of mine, and the last visit stays until my next dart', () => {
    expect(replay(play(solo(), 'T20 S5 S20/T20 S20 S20/S20 S20 S20/S16 D20'), 0, 4)).toEqual([
      '301: ', '241: T20', '236: T20 S5', '216: T20 S5 S20', '156: T20',
    ]);
  });

  test('finishes, and stays finished', () => {
    expect(replay(play(solo(), 'T20 T20 T20/T20 S20 S1/D20'), 6, 11)).toEqual([
      '40: T20 S20 S1', '0: D20 finished', '0: D20 finished', '0: D20 finished', '0:  finished', '0:  finished',
    ]);
    expect(replay(play(solo(), 'T20 T20 T20/T20 S20 S1/S10 S10 D10'), 8, 10)).toEqual(['20: S10 S10', '0: S10 S10 D10 finished', '0:  finished']);
  });

  test('a bust on the first, second or third dart: the rest of the visit was never thrown', () => {
    const record = play(solo(), 'T20 T20 T20/T20 S20 S1/T20/S10 T20/S10 S10 T20/D20');
    expect(replay(record, 7, 16)).toEqual([
      '40: T20 bust', '40: T20 - bust', '40: T20 - - bust',
      '30: S10', '40: S10 T20 bust', '40: S10 T20 - bust',
      '30: S10', '20: S10 S10', '40: S10 S10 T20 bust',
      '0: D20 finished',
    ]);
  });

  test('darts marked "not thrown"', () => {
    const record = skipRest(correctDart(play(solo(), 'T20 T20 T20/T20 S20 S1/T20/D10'), 2, 0, { field: 'S20' }).match);
    expect(replay(record, 7, 10)).toEqual(['20: S20', '20: S20 -', '20: S20 - -', '0: D10 finished']);
  });

  test('keeps positions, and does without', () => {
    const pos = { x: 1.5, y: -103 };
    const record: Match = { ...solo(), legs: [{ visits: [{ darts: [{ field: 'T20', pos }, { field: 'S5' }, { field: 'S1' }] }] }] };
    expect(ghostAt(record, 2).darts).toEqual([{ field: 'T20', pos }, { field: 'S5' }]);
  });
});

test('random play with undo, corrections and pauses: ghost, screen and line always agree', () => {
  let seed = 11;
  const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const dart = (match: Match): { field: Field } => {
    const { turn } = playMatch(match).current;
    const route = turn && suggestCheckout(turn.remaining, turn.dartsLeft, 'double');
    const n = pick(20) + 1;
    return { field: route && pick(3) ? route[0]! : (['T20', 'S20', `S${n}`, `T${n}`] as Field[])[pick(4)]! };
  };
  const leg = () => {
    let session = openSession(solo());
    while (view(session).phase !== 'won') session = enterDart(session, dart(session.match))?.session ?? goOn(session);
    return session.match;
  };

  let ghostFirst = 0;
  let playerFirst = 0;
  let fills = 0;
  for (let game = 0; game < 300; game++) {
    const saved: SavedMatch = { id: 'r', createdAt: '', updatedAt: '', deleted: false, status: 'finished', match: leg() };
    const record = soloRecords([saved], 'ann', { start: 301, out: 'double' }).darts!;
    let session: Session = openSession(solo());
    const check = () => {
      const { darts, ahead } = race(session.match, record);
      const ghost = ghostAt(record.match.match, darts);
      const shown = view(session);
      expect(ghost.remaining - shown.remaining[0]!).toBe(ahead);
      expect(ghost.status === 'finished').toBe(darts >= record.value);
      // Opening the app again skips a pause, and changes nothing else.
      expect(view(openSession(session.match)).remaining).toEqual(shown.remaining);
      // The same place in the visit as the player, except after a bust or a win.
      if (shown.phase === 'throw' && shown.darts.length > 0 && ghost.status !== 'finished') expect(ghost.darts).toHaveLength(shown.darts.length);
      if (shown.filling) fills++;
      return ghost;
    };
    let ghost = check();
    while (view(session).phase !== 'won') {
      const { visits } = playMatch(session.match).current;
      const v = visits.length > 0 ? pick(visits.length) : 0;
      const what = pick(12);
      // A bust that wasn't one leaves an earlier visit without all its darts.
      const bust = visits.findIndex((b) => b.outcome === 'bust' && b.darts.length < 3);
      if (what === 0) session = undoDart(session);
      else if (what === 1 && visits.length > 0) session = correct(session, v, pick(visits[v]!.darts.length), dart(session.match)).session;
      else if (what === 3 && bust >= 0) session = correct(session, bust, visits[bust]!.darts.length - 1, { field: 'MISS' }).session;
      else if (what === 2 && view(session).filling) session = notThrown(session);
      else session = enterDart(session, dart(session.match))?.session ?? goOn(session);
      ghost = check();
    }
    if (ghost.status === 'finished') ghostFirst++;
    else playerFirst++;
  }
  expect(Math.min(ghostFirst, playerFirst, fills)).toBeGreaterThan(20);
});
