import { describe, expect, test } from 'vitest';
import type { SavedMatch } from '../db/db.ts';
import {
  correctDart, createMatch, playMatch, skipRest, undo, type Match, type MatchSettings,
} from '../game/index.ts';
import { play } from '../game/testing.ts';
import { matchStats, playerStats } from './stats.ts';

const newMatch = (over: Partial<MatchSettings> = {}): Match =>
  createMatch({ start: 301, out: 'double', legsToWin: 1, players: ['ann', 'bo'], ...over });
const solo = (over: Partial<MatchSettings> = {}) => newMatch({ players: ['ann'], ...over });
const save = (match: Match, over: Partial<SavedMatch> = {}): SavedMatch => ({
  id: 'm', createdAt: '', updatedAt: '', deleted: false, status: 'finished', match, ...over,
});
const D301 = { start: 301, out: 'double' } as const;

// Two visits each: Ann 180 and 81, Bo 60 and 100. Ann is on 40, Bo on 141.
const OPENING = 'T20 T20 T20/S20 S20 S20/T20 S20 S1/T20 S20 S20/';

describe('one match', () => {
  test('a win on the first dart of the visit counts one dart', () => {
    const match = play(newMatch(), `${OPENING}D20`);
    expect(matchStats(match, 0)).toEqual({
      matches: 1, matchesPlayed: 1, matchesWon: 1, legsPlayed: 1, legsWon: 1,
      average: (301 / 7) * 3, firstNine: (301 / 7) * 3,
      highestVisit: 180, tons: 0, ton40s: 0, ton80s: 1, highestCheckout: 40, bestLeg: 7,
    });
    expect(matchStats(match, 1)).toEqual({
      matches: 1, matchesPlayed: 1, matchesWon: 0, legsPlayed: 1, legsWon: 0,
      average: (160 / 6) * 3, firstNine: (160 / 6) * 3,
      highestVisit: 100, tons: 1, ton40s: 0, ton80s: 0, highestCheckout: null, bestLeg: null,
    });
  });

  test('a win on the second dart counts two, and the checkout is the whole visit', () => {
    const match = play(newMatch(), `${OPENING}S20 D10`);
    expect(matchStats(match, 0)).toMatchObject({ average: (301 / 8) * 3, highestCheckout: 40, bestLeg: 8 });
  });

  test('a bust scores 0 and counts three darts', () => {
    // Bust on the first dart, then a bust after scoring first.
    const match = play(solo(), 'T20 T20 T20/T20 S20 S1/T20/S20 S19/D20');
    expect(playMatch(match).winner).toBe(0);
    expect(matchStats(match, 0)).toMatchObject({ average: (301 / 13) * 3, bestLeg: 13, highestVisit: 180, highestCheckout: 40 });
  });

  test('first nine is the first three visits, busts included', () => {
    const match = play(solo(), 'T20 T20 T20/T20 S20 S1/T20/D20');
    expect(matchStats(match, 0).firstNine).toBe((261 / 9) * 3);
  });

  test('darts that were not thrown count, but score 0', () => {
    // Ann busts on the first dart. Corrected, the visit is short and is marked "not thrown".
    let match = play(newMatch(), `${OPENING}T20/S1 S1 S1`);
    match = skipRest(correctDart(match, 4, 0, { field: 'S20' }).match);
    match = play(match, 'D10');
    expect(playMatch(match).winner).toBe(0);
    expect(matchStats(match, 0)).toMatchObject({ average: (301 / 10) * 3, bestLeg: 10, highestCheckout: 20 });
    expect(matchStats(match, 1)).toMatchObject({ average: (163 / 9) * 3 });
  });

  test('a corrected dart changes the numbers, and undo takes it back', () => {
    const before = play(solo(), 'T20 T20 T20/T20 S20 S1');
    const corrected = play(correctDart(before, 0, 0, { field: 'S20' }).match, 'S20 S20 D20');
    expect(matchStats(corrected, 0)).toMatchObject({ ton80s: 0, ton40s: 1, highestVisit: 140, highestCheckout: 80, bestLeg: 9 });
    expect(matchStats(play(undo(play(before, 'S1')), 'D20'), 0)).toMatchObject({ ton80s: 1, bestLeg: 7 });
  });

  test('the limits of 100+, 140+ and 180', () => {
    // 99, 100, 139, 140, then 23 to finish.
    const match = play(solo({ start: 501 }), 'T20 S20 S19/T20 S20 S20/T20 T20 S19/T20 T20 S20/S3 D10');
    expect(matchStats(match, 0)).toMatchObject({ tons: 2, ton40s: 1, ton80s: 0, highestVisit: 140, highestCheckout: 23, bestLeg: 14 });
    const high = play(solo({ start: 501 }), 'T20 T20 T19/T20 T20 T20/T20 T20 D12');
    expect(matchStats(high, 0)).toMatchObject({ tons: 0, ton40s: 2, ton80s: 1, highestCheckout: 144, bestLeg: 9, average: 167 });
  });

  test('several legs: every leg has its own first nine, and the best leg is the shortest one won', () => {
    const slow = `${OPENING}MISS MISS MISS/MISS MISS MISS/D20/`; // the starter wins in 10
    const match = play(newMatch({ legsToWin: 2 }), `${slow}${OPENING}D20/${OPENING}D20`); // Ann, Bo, Ann
    expect(playMatch(match).legsWon).toEqual([2, 1]);
    expect(matchStats(match, 0)).toMatchObject({
      matchesWon: 1, legsPlayed: 3, legsWon: 2, bestLeg: 7,
      average: ((301 + 160 + 301) / (10 + 6 + 7)) * 3,
      firstNine: ((261 + 160 + 301) / (9 + 6 + 7)) * 3,
    });
    expect(matchStats(match, 1)).toMatchObject({ matchesWon: 0, legsWon: 1, bestLeg: 7, highestCheckout: 40 });
  });

  test('three players', () => {
    const match = play(newMatch({ players: ['ann', 'bo', 'cy'] }), 'T20 T20 T20/S1 S1 S1/S2 S2 S2/T20 S20 S1/S1 S1 S1/T20 S20 S20/D20');
    expect([0, 1, 2].map((p) => matchStats(match, p).average)).toEqual([(301 / 7) * 3, 3, 53]);
  });
});

describe('all matches of a player', () => {
  const won = play(newMatch(), `${OPENING}D20`);

  test('adds up points and darts, not averages', () => {
    const lost = play(newMatch({ players: ['bo', 'ann'] }), `${OPENING}D20`);
    expect(playerStats([save(won), save(lost)], 'ann', D301)).toMatchObject({
      matches: 2, matchesPlayed: 2, matchesWon: 1, legsPlayed: 2, legsWon: 1, average: (461 / 13) * 3, bestLeg: 7,
    });
  });

  test('abandoned, unfinished and deleted matches never count', () => {
    const broken = play(newMatch(), 'T20 T20 T20');
    const nothing = playerStats([], 'ann', D301);
    expect(playerStats([
      save(broken, { status: 'abandoned' }),
      save(broken, { status: 'active' }),
      save(won, { status: 'active' }),
      save(won, { deleted: true }),
    ], 'ann', D301)).toEqual(nothing);
    expect(nothing).toMatchObject({ matches: 0, average: null, firstNine: null, highestVisit: null, highestCheckout: null, bestLeg: null });
  });

  test('an abandoned match with a leg won still doesn’t count', () => {
    const match = play(newMatch({ legsToWin: 2 }), `${OPENING}D20`);
    expect(playerStats([save(match, { status: 'abandoned' })], 'ann', D301).matches).toBe(0);
  });

  test('only the chosen kind of game', () => {
    const single = play(newMatch({ out: 'single' }), `${OPENING}S20 S20`);
    const all = [save(won), save(single)];
    expect(playerStats(all, 'ann', D301).bestLeg).toBe(7);
    expect(playerStats(all, 'ann', { start: 301, out: 'single' }).bestLeg).toBe(8);
    expect(playerStats(all, 'ann', { start: 501, out: 'double' }).matches).toBe(0);
  });

  test('solo counts for everything except matches and legs won', () => {
    const match = play(solo(), 'T20 T20 T20/T20 S20 S1/D20');
    expect(playerStats([save(match)], 'ann', D301)).toMatchObject({
      matches: 1, matchesPlayed: 0, matchesWon: 0, legsPlayed: 0, legsWon: 0, bestLeg: 7, highestCheckout: 40,
    });
  });

  test('matches of others don’t count', () => {
    expect(playerStats([save(won)], 'cy', D301).matches).toBe(0);
  });
});
