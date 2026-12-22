import { describe, expect, test } from 'vitest';
import { fieldValue, isField, type Field } from '../game/index.ts';
import { dartAt, fieldAt, RING, SECTORS } from './board.ts';

/** A position by distance from the centre and degrees clockwise from the top. */
const at = (r: number, degrees = 0) => {
  const a = (degrees * Math.PI) / 180;
  return { x: r * Math.sin(a), y: -r * Math.cos(a) };
};
const NEAR = 0.01; // mm, and degrees for the sectors

describe('rings', () => {
  // Straight up is the middle of 20.
  test.each<[number, Field, Field | null]>([
    [6.35, 'BULL', '25'],
    [15.9, '25', 'S20'],
    [99, 'S20', 'T20'],
    [107, 'T20', 'S20'],
    [162, 'S20', 'D20'],
    [170, 'D20', 'MISS'],
    [226.5, 'MISS', null],
  ])('%f mm: %s inside, %s outside', (edge, inside, outside) => {
    expect(fieldAt(at(edge - NEAR))).toBe(inside);
    expect(fieldAt({ x: 0, y: -edge })).toBe(inside); // exactly on the edge
    expect(fieldAt(at(edge + NEAR))).toBe(outside);
  });

  test('the same all the way round', () => {
    for (let degrees = 0; degrees < 360; degrees += 4.5) {
      const kind = (r: number) => fieldAt(at(r, degrees))?.replace(/\d+$/, (n) => (n === '25' ? n : ''));
      const kinds = [0, RING.bull, RING.outerBull, RING.trebleInner, RING.treble, RING.doubleInner, RING.double];
      expect(kinds.map((r) => kind(r + NEAR))).toEqual(['BULL', '25', 'S', 'T', 'S', 'D', 'MISS']);
    }
  });

  test('the centre is the bull', () => expect(fieldAt({ x: 0, y: 0 })).toBe('BULL'));
});

describe('sectors', () => {
  test.each(SECTORS.map((n, i) => [n, i] as const))('%i, both sides of both wires', (n, i) => {
    const before = SECTORS[(i + 19) % 20]!;
    const after = SECTORS[(i + 1) % 20]!;
    const [from, to] = [i * 18 - 9, i * 18 + 9];
    for (const [r, ring] of [[20, 'S'], [98, 'S'], [103, 'T'], [120, 'S'], [166, 'D']] as const) {
      expect(fieldAt(at(r, from - NEAR))).toBe(`${ring}${before}`);
      expect(fieldAt(at(r, from + NEAR))).toBe(`${ring}${n}`);
      expect(fieldAt(at(r, i * 18))).toBe(`${ring}${n}`);
      expect(fieldAt(at(r, to - NEAR))).toBe(`${ring}${n}`);
      expect(fieldAt(at(r, to + NEAR))).toBe(`${ring}${after}`);
    }
  });

  test('y points down and x to the right', () => {
    expect(fieldAt({ x: 0, y: -103 })).toBe('T20');
    expect(fieldAt({ x: 103, y: 0 })).toBe('T6');
    expect(fieldAt({ x: 0, y: 103 })).toBe('T3');
    expect(fieldAt({ x: -103, y: 0 })).toBe('T11');
  });
});

describe('off the board', () => {
  test('is not a dart, also in the corners', () => {
    for (const pos of [{ x: 226.6, y: 0 }, { x: 0, y: -227 }, { x: 170, y: 170 }, { x: -1e6, y: 0 }]) {
      expect(fieldAt(pos)).toBeNull();
      expect(dartAt(pos)).toBeNull();
    }
    expect(fieldAt({ x: NaN, y: 0 })).toBeNull();
  });
});

describe('a dart', () => {
  test('keeps its position to a tenth of a millimetre, misses too', () => {
    expect(dartAt({ x: 1.234, y: -103.06 })).toEqual({ field: 'T20', pos: { x: 1.2, y: -103.1 } });
    expect(dartAt({ x: -0.01, y: 190.04 })).toEqual({ field: 'MISS', pos: { x: 0, y: 190 } });
  });

  test('always has the field its saved position gives', () => {
    const seen = new Set<Field>();
    for (let x = -226; x < 227; x += 1.37) {
      for (let y = -226; y < 227; y += 1.37) {
        const dart = dartAt({ x, y });
        if (!dart) continue;
        if (fieldAt(dart.pos!) !== dart.field || !isField(dart.field)) throw new Error(`${x} ${y}`);
        seen.add(dart.field);
      }
    }
    expect(seen.size).toBe(20 * 3 + 3); // every field can be hit
    expect(Math.max(...[...seen].map(fieldValue))).toBe(60);
  });
});
