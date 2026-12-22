import { describe, expect, test } from 'vitest';
import { dartEffect, fieldValue, isDouble, suggestCheckout, type Field, type OutRule } from './index.ts';

const NUMBERS = Array.from({ length: 20 }, (_, i) => i + 1);
const FIELDS = [
  ...NUMBERS.flatMap((n) => [`S${n}`, `D${n}`, `T${n}`] as Field[]),
  '25',
  'BULL',
] as Field[];

/** Every score that can be finished with exactly n darts, found by trying all of them. */
function finishable(out: OutRule): Set<number>[] {
  const last = FIELDS.filter((f) => out === 'single' || isDouble(f)).map(fieldValue);
  const byDarts = [new Set<number>(), new Set(last)];
  for (const n of [2, 3]) {
    byDarts[n] = new Set([...byDarts[n - 1]!].flatMap((rest) => FIELDS.map((f) => rest + fieldValue(f))));
  }
  return byDarts;
}

describe.each<OutRule>(['double', 'single'])('every score from 501 down, %s out', (out) => {
  const exact = finishable(out);

  test.each([1, 2, 3])('with %i darts left', (dartsLeft) => {
    for (let score = 1; score <= 501; score++) {
      const fewest = [1, 2, 3].find((n) => n <= dartsLeft && exact[n]!.has(score));
      const route = suggestCheckout(score, dartsLeft, out);
      const label = `${score} with ${dartsLeft}: ${route?.join(' ')}`;
      if (fewest === undefined) {
        expect(route, label).toBeNull();
        continue;
      }
      expect(route, label).not.toBeNull();
      expect(route!.length, label).toBeLessThanOrEqual(dartsLeft);
      if (out === 'single') expect(route!.length, label).toBe(fewest);
      // Thrown by the real rules: every dart scores and the last one wins.
      let left = score;
      const effects = route!.map((field) => {
        expect(FIELDS, label).toContain(field);
        const effect = dartEffect(left, { field }, out);
        left -= fieldValue(field);
        return effect;
      });
      expect(left, label).toBe(0);
      expect(effects, label).toEqual([...route!.slice(1).map(() => 'score'), 'win']);
    }
  });
});

test('the brute force itself agrees with the known impossible finishes', () => {
  const all = finishable('double');
  const missing = Array.from({ length: 169 }, (_, i) => i + 2).filter((s) => !all.some((set) => set.has(s)));
  expect(missing).toEqual([159, 162, 163, 165, 166, 168, 169]);
});

test.each<[number, number, OutRule, string | undefined]>([
  [170, 3, 'double', 'T20 T20 BULL'],
  [100, 3, 'double', 'T20 D20'],
  [40, 3, 'double', 'D20'],
  [50, 3, 'double', 'S10 D20'],
  [50, 1, 'double', 'BULL'],
  [110, 3, 'double', 'T20 S10 D20'],
  [110, 2, 'double', 'T20 BULL'],
  [39, 3, 'double', 'S7 D16'],
  [3, 2, 'double', 'S1 D1'],
  [3, 1, 'double', undefined],
  [1, 3, 'double', undefined],
  [1, 3, 'single', 'S1'],
  [20, 3, 'single', 'S20'],
  [25, 3, 'single', '25'],
  [50, 3, 'single', 'BULL'],
  [35, 3, 'single', 'S20 S15'],
  [180, 3, 'single', 'T20 T20 T20'],
])('%i left with %i darts, %s out: %s', (score, dartsLeft, out, route) => {
  expect(suggestCheckout(score, dartsLeft, out)?.join(' ')).toBe(route);
});

test('single out never uses a harder set of fields than needed', () => {
  const effort = (f: Field) => (f === 'BULL' ? 4 : f === '25' ? 2 : f[0] === 'S' ? 1 : 3);
  const cheapest = new Map<number, number>();
  for (const a of FIELDS) {
    for (const b of FIELDS) {
      const score = fieldValue(a) + fieldValue(b);
      cheapest.set(score, Math.min(cheapest.get(score) ?? 99, effort(a) + effort(b)));
    }
  }
  for (const [score, best] of cheapest) {
    const route = suggestCheckout(score, 2, 'single')!;
    if (route.length === 2) expect(effort(route[0]!) + effort(route[1]!), String(score)).toBe(best);
  }
});
