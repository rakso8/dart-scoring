import { describe, expect, test } from 'vitest';
import { dartEffect, playLeg, type Field, type LegRules, type OutRule } from './index.ts';
import { visits } from './testing.ts';

const rules = (over: Partial<LegRules> = {}): LegRules => ({
  start: 301,
  out: 'double',
  playerCount: 1,
  starter: 0,
  ...over,
});
const solo = (text: string, over: Partial<LegRules> = {}) => playLeg({ visits: visits(text) }, rules(over));

describe('what one dart does', () => {
  test.each<[number, Field, OutRule, string]>([
    // left, dart, out rule, effect
    [20, 'T20', 'double', 'bust'],
    [20, 'T20', 'single', 'bust'],
    [21, 'S20', 'double', 'bust'], // 1 left
    [21, 'S20', 'single', 'score'],
    [22, 'S20', 'double', 'score'], // 2 left can still be finished
    [20, 'D10', 'double', 'win'],
    [20, 'D10', 'single', 'win'],
    [20, 'S20', 'double', 'bust'], // 0 on the wrong field
    [20, 'S20', 'single', 'win'],
    [60, 'T20', 'double', 'bust'],
    [60, 'T20', 'single', 'win'],
    [50, 'BULL', 'double', 'win'],
    [50, 'BULL', 'single', 'win'],
    [25, '25', 'double', 'bust'], // the outer bull is not a double
    [25, '25', 'single', 'win'],
    [51, 'BULL', 'double', 'bust'],
    [1, 'S1', 'single', 'win'],
    [2, 'MISS', 'double', 'score'],
    [1, 'MISS', 'single', 'score'],
  ])('%i left, %s, %s out: %s', (left, field, out, effect) => {
    expect(dartEffect(left, { field }, out)).toBe(effect);
  });
});

describe('busts', () => {
  // 301 - 180 - 81 = 40
  test('the score goes back to before the visit, not before the dart', () => {
    const leg = solo('T20 T20 T20/T20 S20 S1/S10 S10 T20');
    expect(leg.visits[2]).toMatchObject({ before: 40, after: 40, outcome: 'bust' });
    expect(leg.remaining).toEqual([40]);
  });

  test('the visit ends on the bust dart', () => {
    const leg = solo('T20 T20 T20/T20 S20 S1/T20');
    expect(leg.visits[2]!.outcome).toBe('bust');
    expect(leg.turn).toMatchObject({ visit: 3, remaining: 40, dartsLeft: 3 });
  });

  test('1 left is a bust in double out and played on in single out', () => {
    const text = 'T20 T20 T20/T20 S20 S1/S20 S19';
    expect(solo(text).remaining).toEqual([40]);
    expect(solo(text, { out: 'single' })).toMatchObject({
      remaining: [1],
      winner: null,
      turn: { visit: 2, dartsLeft: 1 },
    });
  });

  test('0 on a single is a bust in double out and a win in single out', () => {
    const text = 'T20 T20 T20/T20 S20 S1/S20 S20';
    expect(solo(text)).toMatchObject({ remaining: [40], winner: null });
    expect(solo(text, { out: 'single' })).toMatchObject({ remaining: [0], winner: 0, turn: null });
  });

  test('a bust belongs to one player only', () => {
    const leg = solo('T20 T20 T20/S20 S20 S20/T20 T20 S5', { playerCount: 2 });
    expect(leg.remaining).toEqual([121, 241]);
    expect(solo('T20 T20 T20/S20 S20 S20/T20 T20 S1', { playerCount: 2 }).remaining).toEqual([121, 241]);
  });
});

describe('winning', () => {
  test('the bull finishes a double-out leg', () => {
    // 301 - 180 - 71 = 50
    const leg = solo('T20 T20 T20/T20 S11 MISS/BULL');
    expect(leg).toMatchObject({ remaining: [0], winner: 0, turn: null });
  });

  test('301 straight in: the first dart counts, whatever it is', () => {
    expect(solo('S1').remaining).toEqual([300]);
  });

  test('a nine-dart 501', () => {
    const leg = solo('T20 T20 T20/T20 T20 T20/T20 T19 D12', { start: 501 });
    expect(leg.winner).toBe(0);
    expect(leg.visits.reduce((sum, v) => sum + v.countedDarts, 0)).toBe(9);
  });
});

describe('counted darts', () => {
  const counted = (text: string) => solo(text).visits.map((v) => v.countedDarts);

  test('a finished visit is three and one in progress is what was thrown', () => {
    expect(counted('S20 S20 S20/S20')).toEqual([3, 1]);
    expect(counted('S20 S20 S20/S20 S20')).toEqual([3, 2]);
  });

  test('a bust is three, also after one dart', () => {
    expect(counted('T20 T20 T20/T20 S20 S1/T20')).toEqual([3, 3, 3]);
  });

  test('the winning visit is only the darts thrown', () => {
    expect(counted('T20 T20 T20/T20 S20 S1/D20')).toEqual([3, 3, 1]);
    expect(counted('T20 T20 T20/T20 S20 S1/S20 D10')).toEqual([3, 3, 2]);
    expect(counted('T20 T20 T20/T20 S20 S1/MISS S20 D10')).toEqual([3, 3, 3]);
  });

  test('a visit marked "not thrown" is three', () => {
    const leg = playLeg({ visits: [{ ...visits('S20')[0]!, skipped: true }] }, rules());
    expect(leg.visits[0]).toMatchObject({ countedDarts: 3, after: 281, outcome: 'done' });
  });
});

describe('whose turn', () => {
  test('goes round in order from the starter', () => {
    const over = { playerCount: 3, starter: 1 };
    expect(solo('S1', over).turn).toMatchObject({ player: 1, dartsLeft: 2, visit: 0 });
    expect(solo('S1 S1 S1', over).turn).toMatchObject({ player: 2, dartsLeft: 3, visit: 1 });
    expect(solo('S1 S1 S1/S1 S1 S1', over).turn).toMatchObject({ player: 0 });
    expect(solo('S1 S1 S1/S1 S1 S1/S1 S1 S1', over).turn).toMatchObject({ player: 1, remaining: 298 });
  });

  test('an empty leg starts with the starter', () => {
    expect(playLeg({ visits: [] }, rules({ playerCount: 4, starter: 3 })).turn).toEqual({
      player: 3, visit: 0, remaining: 301, dartsLeft: 3, filling: false,
    });
  });
});
