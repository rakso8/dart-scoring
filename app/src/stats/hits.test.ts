import { describe, expect, test } from 'vitest';
import { correctDart, createMatch, throwDart, type Match } from '../game/index.ts';
import { play } from '../game/testing.ts';
import { hitsIn, hitsInAll, liveHits } from './hits.ts';

const start = (legsToWin = 1) => createMatch({ start: 301, out: 'double', legsToWin, players: ['ann', 'bo'] });
/** Singles of 1, told apart by x. */
const at = (match: Match, ...xs: number[]) =>
  xs.reduce((m, x) => throwDart(m, { field: 'S1', pos: { x, y: 0 } }).match, match);
const xs = (list: { x: number }[]) => list.map((p) => p.x);

describe('after a match', () => {
  const match = play(at(start(), 1, 2, 3, 11, 12, 13, 4), 'S1 MISS');

  test('per player or everyone, and how many have no position', () => {
    expect(xs(hitsIn(match, 'ann').positions)).toEqual([1, 2, 3, 4]);
    expect(hitsIn(match, 'ann').without).toBe(2);
    expect(xs(hitsIn(match, 'bo').positions)).toEqual([11, 12, 13]);
    expect(hitsIn(match, null)).toMatchObject({ positions: { length: 7 }, without: 2 });
    expect(hitsIn(match, 'cy')).toEqual({ positions: [], without: 0 });
  });

  test('all matches together', () => {
    expect(hitsInAll([match, match], 'ann')).toMatchObject({ positions: { length: 8 }, without: 4 });
  });

  test('misses with a position are drawn', () => {
    const miss = throwDart(start(), { field: 'MISS', pos: { x: 0, y: -180 } }).match;
    expect(hitsIn(miss, 'ann').positions).toEqual([{ x: 0, y: -180 }]);
  });
});

describe('during a match', () => {
  const live = (match: Match, player: number, visit?: number) => {
    const { older, latest } = liveHits(match, player, visit);
    return [xs(older), xs(latest)];
  };

  test('the latest visit is apart', () => {
    const match = at(start(), 1, 2, 3, 11, 12, 13);
    expect(live(start(), 0)).toEqual([[], []]);
    expect(live(match, 0)).toEqual([[], [1, 2, 3]]);
    expect(live(at(match, 4), 0)).toEqual([[1, 2, 3], [4]]);
    expect(live(at(match, 4), 1)).toEqual([[], [11, 12, 13]]);
  });

  test('a latest visit from the number keys leaves nothing marked', () => {
    expect(live(play(at(start(), 1, 2, 3, 11, 12, 13), 'S5'), 0)).toEqual([[1, 2, 3], []]);
  });

  test('covers earlier legs', () => {
    const won = play(at(start(2), 1), 'T20 T20/S1 S1 S1/T20 T20 S20/S1 S1 S1/D20');
    expect(live(won, 0)).toEqual([[1], []]);
    expect(live(at(won, 11), 1)).toEqual([[], [11]]); // Bo starts leg two
  });

  test('while filling an earlier visit, that visit is the marked one', () => {
    const bust = at(play(start(), 'T20 T20 T20/S1 S1 S1/T20 S20 S1/S1 S1 S1/T20'), 11, 12, 13);
    const { match } = correctDart(bust, 4, 0, { field: 'S1', pos: { x: 5, y: 0 } });
    expect(live(match, 0, 4)).toEqual([[], [5]]);
  });
});
