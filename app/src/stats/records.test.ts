import { describe, expect, test } from 'vitest';
import type { SavedMatch } from '../db/db.ts';
import {
  correctDart, createMatch, fewestDarts, playMatch, skipRest, suggestCheckout, throwDart, undo,
  type Field, type Match, type MatchSettings,
} from '../game/index.ts';
import { play } from '../game/testing.ts';
import { newRecords, race, scoreAfter, soloRecords } from './records.ts';

const solo = (over: Partial<MatchSettings> = {}): Match =>
  createMatch({ start: 301, out: 'double', legsToWin: 1, players: ['ann'], ...over });
/** Later days are newer. */
const save = (id: string, day: number, match: Match, over: Partial<SavedMatch> = {}): SavedMatch => ({
  id, createdAt: `2026-12-${String(day).padStart(2, '0')}T12:00:00.000Z`, updatedAt: '', deleted: false, status: 'finished', match, ...over,
});
const D301 = { start: 301, out: 'double' } as const;

const IN_7 = play(solo(), 'T20 T20 T20/T20 S20 S1/D20'); // checkout 40, one 180
const IN_9 = play(solo(), 'T20 T20 S20/T20 S20 S1/S20 S20 D20'); // checkout 80
const IN_12 = play(solo(), 'S20 S20 S20/S20 S20 S20/S20 S20 S1/T20 T20 D10'); // checkout 140

/** Which match holds what, as "id value". */
const held = (matches: SavedMatch[], game: Parameters<typeof soloRecords>[2] = D301, player = 'ann') => {
  const { darts, firstNine, checkout, ton80s } = soloRecords(matches, player, game);
  return [darts, firstNine, checkout, ton80s].map((r) => r && `${r.match.id} ${Math.round(r.value * 10) / 10}`);
};

describe('records', () => {
  test('each record knows its match', () => {
    const all = [save('slow', 1, IN_12), save('fast', 2, IN_7), save('middle', 3, IN_9)];
    expect(held(all)).toEqual(['fast 7', 'fast 129', 'slow 140', 'fast 1']);
    expect(held(all.slice(0, 1))).toEqual(['slow 12', 'slow 53.7', 'slow 140', null]);
    expect(held([])).toEqual([null, null, null, null]);
  });

  test('on a tie the older match keeps it, in whatever order they are read', () => {
    const [older, newer] = [save('older', 1, IN_7), save('newer', 2, IN_7)];
    expect(held([newer, older])).toEqual(held([older, newer]));
    expect(held([newer, older])).toEqual(['older 7', 'older 129', 'older 40', 'older 1']);
  });

  test('a deleted record match gives way to the next best', () => {
    const all = [save('best', 1, IN_7, { deleted: true }), save('second', 2, IN_9), save('third', 3, IN_12)];
    expect(held(all)).toEqual(['second 9', 'second 100.3', 'third 140', null]);
  });

  test('only finished solo matches of this player', () => {
    const versus = play(createMatch({ ...D301, legsToWin: 1, players: ['ann', 'bo'] }), 'T20 T20 T20/S1 S1 S1/T20 S20 S1/S1 S1 S1/D20');
    expect(playMatch(versus).winner).toBe(0);
    expect(held([
      save('a', 1, versus),
      save('b', 1, IN_7, { status: 'active' }),
      save('c', 1, play(solo(), 'T20 T20 T20'), { status: 'abandoned' }),
      save('d', 1, play(solo({ players: ['bo'] }), 'T20 T20 T20/T20 S20 S1/D20')),
    ])).toEqual([null, null, null, null]);
  });

  test('the four kinds of game are apart', () => {
    const all = [
      save('501 double', 1, play(solo({ start: 501 }), 'T20 T20 T20/T20 T20 T20/T20 T19 D12')),
      save('501 single', 1, play(solo({ start: 501, out: 'single' }), 'T20 T20 T20/T20 T20 T20/T20 T20 S20/S1')),
      save('301 double', 1, IN_7),
      save('301 single', 1, play(solo({ out: 'single' }), 'T20 T20 T20/T20 T20 S1')),
    ];
    expect(held(all, { start: 501, out: 'double' })).toEqual(['501 double 9', '501 double 167', '501 double 141', '501 double 2']);
    expect(held(all, { start: 501, out: 'single' })).toEqual(['501 single 10', '501 single 166.7', '501 single 1', '501 single 2']);
    expect(held(all, { start: 301, out: 'double' })).toEqual(['301 double 7', '301 double 129', '301 double 40', '301 double 1']);
    expect(held(all, { start: 301, out: 'single' })).toEqual(['301 single 6', '301 single 150.5', '301 single 121', '301 single 1']);
  });

  test('a bust counts three darts', () => {
    expect(held([save('a', 1, play(solo(), 'T20 T20 T20/T20 S20 S1/T20/D20'))])).toEqual(['a 10', 'a 87', 'a 40', 'a 1']);
  });
});

describe('broken and equalled', () => {
  const before = (...matches: Match[]) => soloRecords(matches.map((m, i) => save(String(i), i + 1, m)), 'ann', D301);

  test('the first match sets everything, but no 180s is no record', () => {
    expect(newRecords(IN_9, before())).toEqual([
      { kind: 'darts', value: 9, previous: null },
      { kind: 'firstNine', value: (301 / 9) * 3, previous: null },
      { kind: 'checkout', value: 80, previous: null },
    ]);
  });

  test('better, equal and worse', () => {
    // Fewer darts and the first 180, but a lower checkout.
    expect(newRecords(IN_7, before(IN_9)).map((r) => [r.kind, r.value > (r.previous ?? 0), r.previous])).toEqual([
      ['darts', false, 9], ['firstNine', true, (301 / 9) * 3], ['ton80s', true, null],
    ]);
    expect(newRecords(IN_7, before(IN_7)).every((r) => r.value === r.previous)).toBe(true);
    expect(newRecords(IN_7, before(IN_7))).toHaveLength(4);
    expect(newRecords(IN_9, before(IN_7, IN_12))).toEqual([]);
  });

  test('follows a correction', () => {
    const match = play(solo(), 'T20 T20 T20/T20 S20 S1/S20 D10');
    expect(newRecords(match, before(IN_7)).map((r) => r.kind)).toEqual(['checkout', 'ton80s']);
    // S20 was really a D20, which wins a dart earlier.
    const corrected = correctDart(match, 2, 0, { field: 'D20' }).match;
    expect(newRecords(corrected, before(IN_7)).map((r) => r.kind)).toEqual(['darts', 'firstNine', 'checkout', 'ton80s']);
  });
});

describe('fewest darts to finish', () => {
  const SECTORS = Array.from({ length: 20 }, (_, i) => i + 1);
  const FIELDS = ['25', 'BULL', 'MISS', ...SECTORS.flatMap((n) => [`S${n}`, `D${n}`, `T${n}`])] as Field[];

  test.each(['single', 'double'] as const)('%s out, against every possible dart from every score', (out) => {
    // What the rules themselves say about every dart at every score.
    const wins: boolean[] = [];
    const next: number[][] = [];
    for (let score = 1; score <= 501; score++) {
      const legs = FIELDS.map((field) => {
        // Reach the score in a leg that starts from it.
        const leg = throwDart(createMatch({ start: score as 501, out, legsToWin: 1, players: ['a'] }), { field }).match;
        return playMatch(leg).current;
      });
      wins[score] = legs.some((l) => l.winner === 0);
      next[score] = [...new Set(legs.filter((l) => l.winner === null && l.visits[0]!.outcome === 'open').map((l) => l.remaining[0]!))];
    }
    for (let score = 1; score <= 501; score++) {
      let reached = new Set([score]);
      let darts = 1;
      while (darts < 12 && ![...reached].some((s) => wins[s])) {
        reached = new Set([...reached].flatMap((s) => next[s]!));
        darts++;
      }
      expect([score, fewestDarts(score, out)]).toEqual([score, darts < 12 ? darts : Infinity]);
      for (const left of [1, 2, 3]) {
        expect([score, left, suggestCheckout(score, left, out) !== null]).toEqual([score, left, fewestDarts(score, out) <= left]);
      }
    }
  }, 30_000);

  test('known values', () => {
    expect([501, 301, 170, 169, 50, 3, 2, 1, 0].map((s) => fewestDarts(s, 'double'))).toEqual([9, 6, 3, 4, 1, 2, 1, Infinity, 0]);
    expect([501, 301, 180, 179, 60, 59, 1].map((s) => fewestDarts(s, 'single'))).toEqual([9, 6, 3, 4, 1, 2, 1]);
  });
});

describe('score after a number of darts', () => {
  const scores = (match: Match, to: number) => Array.from({ length: to + 1 }, (_, n) => scoreAfter(match, n));

  test('dart by dart, and 0 once finished', () => {
    expect(scores(IN_7, 9)).toEqual([301, 241, 181, 121, 61, 41, 40, 0, 0, 0]);
  });

  test('a bust takes three darts, and the score goes back on the dart that caused it', () => {
    // Bust on the first dart, then on the third.
    const match = play(solo(), 'T20 T20 T20/T20 S20 S1/T20/S10 S10 T20/D20');
    expect(scores(match, 13).slice(6)).toEqual([40, 40, 40, 40, 30, 20, 40, 0]);
  });

  test('darts that were not thrown score 0', () => {
    let match = play(solo(), 'T20 T20 T20/T20 S20 S1/T20/D10');
    match = play(skipRest(correctDart(match, 2, 0, { field: 'S20' }).match), '');
    expect(playMatch(match).winner).toBe(0);
    expect(scores(match, 10).slice(6)).toEqual([40, 20, 20, 20, 0]);
  });
});

describe('against the record leg', () => {
  const against = (match: Match, record: Match) => race(match, { value: soloRecords([save('r', 1, record)], 'ann', match.settings).darts!.value, match: save('r', 1, record) });

  test('ahead, level and behind after the same number of darts', () => {
    expect(against(solo(), IN_9)).toEqual({ darts: 0, ahead: 0, reachable: true });
    expect(against(play(solo(), 'T20 T20'), IN_9)).toEqual({ darts: 2, ahead: 0, reachable: true });
    expect(against(play(solo(), 'T20 T20 T20'), IN_9)).toEqual({ darts: 3, ahead: 40, reachable: true });
    expect(against(play(solo(), 'T20 S20 S20/S20'), IN_9)).toEqual({ darts: 4, ahead: -80, reachable: true });
  });

  test('out of reach only when a perfect finish is too late', () => {
    expect(against(play(solo(), 'T20 S20 S20/T20 MISS'), IN_9)).toMatchObject({ darts: 5, reachable: true }); // 141, 4 darts left
    expect(against(play(solo(), 'T20 S20 S20/T20 MISS MISS'), IN_9)).toMatchObject({ darts: 6, reachable: true }); // 141 in 3
    expect(against(play(solo(), 'T20 S20 S20/T20 MISS MISS/MISS'), IN_9)).toMatchObject({ darts: 7, reachable: false });
  });

  test('my bust counts three darts at once', () => {
    const bust = play(solo(), 'T20 T20 T20/T20 S20 S1/T20');
    expect(against(bust, IN_12)).toEqual({ darts: 9, ahead: 140 - 40, reachable: true });
    expect(against(bust, IN_9)).toEqual({ darts: 9, ahead: 0 - 40, reachable: false });
  });

  test('a bust in the record leg counts three darts too', () => {
    const record = play(solo(), 'T20 T20 T20/T20 S20 S1/T20/D20'); // 40 left after 6, 7, 8 and 9
    expect(against(play(solo(), 'T20 T20 T20/T20 S20 S1/S2'), record)).toEqual({ darts: 7, ahead: 2, reachable: true });
    expect(against(play(solo(), 'T20 T20 T20/T20 S20 S1/S2 S2 S2'), record)).toEqual({ darts: 9, ahead: 6, reachable: true });
  });

  test('a won leg equals or misses the record', () => {
    expect(against(IN_9, IN_9)).toEqual({ darts: 9, ahead: 0, reachable: true });
    expect(against(IN_7, IN_9)).toEqual({ darts: 7, ahead: 60, reachable: true });
    expect(against(IN_12, IN_9)).toEqual({ darts: 12, ahead: 0, reachable: false });
  });

  test('a corrected or undone dart counts as if it was thrown that way', () => {
    const match = play(solo(), 'T20 T20 T20/T20');
    expect(against(correctDart(match, 0, 0, { field: 'S20' }).match, IN_9)).toEqual({ darts: 4, ahead: 0, reachable: true });
    expect(against(undo(match), IN_9)).toEqual({ darts: 3, ahead: 40, reachable: true });
  });

  test('a visit that lacks darts after a correction: compares there, then goes on', () => {
    // The bust becomes S4, after two more darts were thrown.
    const short = correctDart(play(solo(), 'T20 T20 T20/T20 S20 S1/T20/S2 S2'), 2, 0, { field: 'S4' }).match;
    expect(against(short, IN_12)).toEqual({ darts: 7, ahead: 161 - 36, reachable: true });
    expect(against(skipRest(short), IN_12)).toEqual({ darts: 11, ahead: 20 - 32, reachable: true });
    expect(against(play(short, 'S4 S4'), IN_12)).toEqual({ darts: 11, ahead: 20 - 24, reachable: true });
  });
});

test('random legs: the line agrees with how the leg really ends', () => {
  let seed = 4;
  const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  let equalled = 0;
  let missed = 0;
  let last: Match | null = null;
  for (let game = 0; game < 400; game++) {
    const out = game < 200 ? 'double' : 'single';
    if (game === 200) last = null;
    let match = solo({ out });
    const steps = [match];
    while (playMatch(match).winner === null) {
      const { remaining, dartsLeft } = playMatch(match).current.turn!;
      const route = suggestCheckout(remaining, dartsLeft, out);
      const n = pick(20) + 1;
      match = throwDart(match, { field: route && pick(3) ? route[0]! : (['T20', 'T20', `S${n}`, `T${n}`] as Field[])[pick(4)]! }).match;
      steps.push(match);
    }
    if (last) {
      const record = { value: soloRecords([save('r', 1, last)], 'ann', { start: 301, out }).darts!.value, match: save('r', 1, last) };
      const races = steps.map((m) => race(m, record));
      const end = races.at(-1)!;
      expect(end.darts).toBe(soloRecords([save('m', 1, match)], 'ann', { start: 301, out }).darts!.value);
      // Once out of reach, always out of reach, and only then is the record missed.
      expect(end.reachable).toBe(end.darts <= record.value);
      expect(races.map((r) => r.reachable)).toEqual(races.map((r) => r.reachable).sort().reverse());
      // The score on the way is the score the leg really had.
      steps.forEach((m, i) => expect(scoreAfter(match, races[i]!.darts)).toBe(playMatch(m).current.remaining[0]));
      if (end.reachable) equalled++;
      else missed++;
    }
    last = match;
  }
  expect(Math.min(equalled, missed)).toBeGreaterThan(50);
});
