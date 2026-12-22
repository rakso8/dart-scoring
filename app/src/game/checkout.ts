// Suggested way to finish a leg.

import { fieldValue, isDouble, type Field } from './field.ts';
import type { OutRule } from './leg.ts';

// The usual double-out chart for 41 and up. 40 and below is worked out.
const CHART: Record<number, string> = {
  170: 'T20 T20 BULL', 167: 'T20 T19 BULL', 164: 'T20 T18 BULL', 161: 'T20 T17 BULL',
  160: 'T20 T20 D20', 158: 'T20 T20 D19', 157: 'T20 T19 D20', 156: 'T20 T20 D18', 155: 'T20 T19 D19',
  154: 'T20 T18 D20', 153: 'T20 T19 D18', 152: 'T20 T20 D16', 151: 'T20 T17 D20', 150: 'T20 T18 D18',
  149: 'T20 T19 D16', 148: 'T20 T20 D14', 147: 'T20 T17 D18', 146: 'T20 T18 D16', 145: 'T20 T19 D14',
  144: 'T20 T20 D12', 143: 'T20 T17 D16', 142: 'T20 T14 D20', 141: 'T20 T19 D12', 140: 'T20 T20 D10',
  139: 'T20 T13 D20', 138: 'T20 T18 D12', 137: 'T20 T19 D10', 136: 'T20 T20 D8', 135: 'T20 T17 D12',
  134: 'T20 T14 D16', 133: 'T20 T19 D8', 132: 'T20 T16 D12', 131: 'T20 T13 D16', 130: 'T20 T18 D8',
  129: 'T19 T16 D12', 128: 'T18 T14 D16', 127: 'T20 T17 D8', 126: 'T19 T19 D6', 125: 'T20 T19 D4',
  124: 'T20 T16 D8', 123: 'T19 T16 D9', 122: 'T18 T18 D7', 121: 'T20 T11 D14', 120: 'T20 S20 D20',
  119: 'T19 T12 D13', 118: 'T20 S18 D20', 117: 'T20 S17 D20', 116: 'T20 S16 D20', 115: 'T20 S15 D20',
  114: 'T20 S14 D20', 113: 'T20 S13 D20', 112: 'T20 S12 D20', 111: 'T20 S19 D16', 110: 'T20 S10 D20',
  109: 'T20 S9 D20', 108: 'T20 S16 D16', 107: 'T19 S10 D20', 106: 'T20 S6 D20', 105: 'T20 S13 D16',
  104: 'T18 S10 D20', 103: 'T19 S6 D20', 102: 'T20 S10 D16', 101: 'T17 S10 D20', 100: 'T20 D20',
  99: 'T19 S10 D16', 98: 'T20 D19', 97: 'T19 D20', 96: 'T20 D18', 95: 'T19 D19', 94: 'T18 D20',
  93: 'T19 D18', 92: 'T20 D16', 91: 'T17 D20', 90: 'T18 D18', 89: 'T19 D16', 88: 'T20 D14',
  87: 'T17 D18', 86: 'T18 D16', 85: 'T15 D20', 84: 'T20 D12', 83: 'T17 D16', 82: 'T14 D20',
  81: 'T19 D12', 80: 'T20 D10', 79: 'T19 D11', 78: 'T18 D12', 77: 'T19 D10', 76: 'T20 D8',
  75: 'T17 D12', 74: 'T14 D16', 73: 'T19 D8', 72: 'T16 D12', 71: 'T13 D16', 70: 'T18 D8',
  69: 'T19 D6', 68: 'T20 D4', 67: 'T17 D8', 66: 'T10 D18', 65: 'T19 D4', 64: 'T16 D8',
  63: 'T13 D12', 62: 'T10 D16', 61: 'T15 D8', 60: 'S20 D20', 59: 'S19 D20', 58: 'S18 D20',
  57: 'S17 D20', 56: 'S16 D20', 55: 'S15 D20', 54: 'S14 D20', 53: 'S13 D20', 52: 'S12 D20',
  51: 'S11 D20', 50: 'S10 D20', 49: 'S9 D20', 48: 'S16 D16', 47: 'S15 D16', 46: 'S6 D20',
  45: 'S13 D16', 44: 'S12 D16', 43: 'S11 D16', 42: 'S10 D16', 41: 'S9 D16',
};

// With fewer darts left than the chart needs, only the bull will do.
const BULL_FINISHES: Record<number, string> = {
  110: 'T20 BULL', 107: 'T19 BULL', 104: 'T18 BULL', 101: 'T17 BULL', 50: 'BULL',
};

function doubleOut(remaining: number, dartsLeft: number): Field[] | null {
  if (remaining < 2) return null;
  if (remaining <= 40) {
    if (remaining % 2 === 0) return [`D${remaining / 2}` as Field];
    if (dartsLeft < 2) return null;
    // Odd: hit the single that leaves the best of these doubles.
    const leave = [32, 16, 8, 4, 2].find((n) => n < remaining && remaining - n <= 20)!;
    return [`S${remaining - leave}` as Field, `D${leave / 2}` as Field];
  }
  for (const chart of [CHART, BULL_FINISHES]) {
    const route = chart[remaining]?.split(' ') as Field[] | undefined;
    if (route && route.length <= dartsLeft) return route;
  }
  return null;
}

// Order decides ties: the hard dart first, high numbers before low.
const DOWN = Array.from({ length: 20 }, (_, i) => 20 - i);
const TARGETS = [
  ...DOWN.map((n) => ({ field: `T${n}` as Field, effort: 3 })),
  ...DOWN.map((n) => ({ field: `D${n}` as Field, effort: 3 })),
  { field: 'BULL' as Field, effort: 4 },
  ...DOWN.map((n) => ({ field: `S${n}` as Field, effort: 1 })),
  { field: '25' as Field, effort: 2 },
].map((t) => ({ ...t, value: fieldValue(t.field) }));

interface Route {
  fields: Field[];
  effort: number;
}

/** The easiest way to score exactly `remaining` with exactly `darts` darts. */
function easiest(remaining: number, darts: number): Route | null {
  let best: Route | null = null;
  for (const { field, value, effort } of TARGETS) {
    let route: Route | null = null;
    if (darts === 1) {
      if (value === remaining) route = { fields: [field], effort };
    } else if (value < remaining) {
      const rest = easiest(remaining - value, darts - 1);
      if (rest) route = { fields: [field, ...rest.fields], effort: effort + rest.effort };
    }
    if (route && (!best || route.effort < best.effort)) best = route;
  }
  return best;
}

function singleOut(remaining: number, dartsLeft: number): Field[] | null {
  if (remaining < 1 || remaining > 60 * dartsLeft) return null;
  for (let darts = 1; darts <= dartsLeft; darts++) {
    const route = easiest(remaining, darts);
    if (route) return route.fields;
  }
  return null;
}

/** One route, or null when the leg can't be finished with the darts left. */
export function suggestCheckout(remaining: number, dartsLeft: number, out: OutRule): Field[] | null {
  return out === 'double' ? doubleOut(remaining, dartsLeft) : singleOut(remaining, dartsLeft);
}

function countFewest(out: OutRule): number[] {
  const finish = new Set(TARGETS.filter((t) => out === 'single' || isDouble(t.field)).map((t) => t.value));
  const fewest = [0];
  for (let left = 1; left <= 501; left++) {
    const rest = TARGETS.filter((t) => t.value < left).map((t) => fewest[left - t.value]!);
    fewest[left] = finish.has(left) ? 1 : 1 + Math.min(...rest);
  }
  return fewest;
}
const FEWEST = { single: countFewest('single'), double: countFewest('double') };

/** Darts needed to finish from this score when every dart is perfect. Infinity when it can't be done: 1 with double out. */
export const fewestDarts = (remaining: number, out: OutRule): number => FEWEST[out][remaining]!;
