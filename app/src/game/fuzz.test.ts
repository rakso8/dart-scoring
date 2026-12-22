import { expect, test } from 'vitest';
import { correctDart, createMatch, playMatch, skipRest, suggestCheckout, throwDart, undo, type Field, type Match } from './index.ts';

// Repeatable random numbers.
function random(seed: number) {
  return (n: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
}

test('random throws, corrections and undos never break a match', () => {
  const pick = random(20261222);
  const field = (): Field => {
    const n = pick(20) + 1;
    return (['MISS', '25', 'BULL', `S${n}`, `D${n}`, `T${n}`, `T${n}`, 'T20'] as Field[])[pick(8)]!;
  };
  let finished = 0;
  for (let game = 0; game < 100; game++) {
    const count = pick(4) + 1;
    let match: Match = createMatch({
      start: 301,
      out: pick(2) ? 'double' : 'single',
      legsToWin: count === 1 ? 1 : pick(3) + 1,
      players: ['a', 'b', 'c', 'd'].slice(0, count),
    });
    const { out } = match.settings;
    for (let step = 0; step < 120; step++) {
      const { winner, current } = playMatch(match);
      const last = match.legs.at(-1)!;
      const action = pick(12);
      const total = () => match.legs.flatMap((l) => l.visits.flatMap((v) => v.darts)).length;
      const size = total();
      if (action === 0) {
        match = undo(match);
      } else if (action === 1 && last.visits.length > 0) {
        const v = pick(last.visits.length);
        const change = correctDart(match, v, pick(last.visits[v]!.darts.length), { field: field() });
        match = change.match;
        expect(total() + change.removed.length).toBe(size);
      } else if (action === 2 && current.turn && last.visits[current.turn.visit]) {
        const skipped = skipRest(match);
        expect(playMatch(undo(skipped))).toEqual(playMatch(match));
        match = skipped;
      } else if (winner === null) {
        // Often follow the suggestion, so legs get finished.
        const route = current.turn && suggestCheckout(current.turn.remaining, current.turn.dartsLeft, out);
        const before = match;
        const change = throwDart(match, { field: route && pick(2) ? route[0]! : field() });
        match = change.match;
        expect(total() + change.removed.length).toBe(size + 1);
        expect(playMatch(undo(match))).toEqual(playMatch(before));
      }
      const result = playMatch(match);
      const leg = result.current;
      // Nothing is stored that the calculation doesn't use.
      expect(leg.visits.map((v) => v.darts)).toEqual(match.legs.at(-1)!.visits.map((v) => v.darts));
      expect(leg.winner === null).toBe(leg.turn !== null);
      for (const left of leg.remaining) expect(left).toBeGreaterThanOrEqual(0);
      if (out === 'double') expect(leg.remaining).not.toContain(1);
      for (const earlier of result.legs.slice(0, -1)) expect(earlier.winner).not.toBeNull();
      if (result.winner !== null) finished++;
    }
  }
  expect(finished).toBeGreaterThan(25);
});
