// The dartboard in millimetres from the centre: which field a position is in.
// x to the right, y downwards, 20 at the top. Knows nothing about screens.

import type { Dart, Field, Position } from '../game/index.ts';

/** Outer edge of each ring. WDF rules, 1995 edition, clause 4.01. */
export const RING = {
  bull: 6.35,
  outerBull: 15.9,
  trebleInner: 99,
  treble: 107,
  doubleInner: 162,
  double: 170,
  board: 226.5,
} as const;

/** The numbers clockwise from the top. */
export const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5] as const;

const SECTOR_DEGREES = 360 / SECTORS.length;

/** The field at a position. A ring includes its outer edge. Null when it is off the board. */
export function fieldAt({ x, y }: Position): Field | null {
  const r = Math.hypot(x, y);
  if (!(r <= RING.board)) return null;
  if (r > RING.double) return 'MISS';
  if (r <= RING.bull) return 'BULL';
  if (r <= RING.outerBull) return '25';
  const degrees = (Math.atan2(x, -y) * 180) / Math.PI; // clockwise from the top
  const sector = Math.floor((degrees + 360 + SECTOR_DEGREES / 2) / SECTOR_DEGREES) % SECTORS.length;
  const ring = r > RING.doubleInner ? 'D' : r > RING.trebleInner && r <= RING.treble ? 'T' : 'S';
  return `${ring}${SECTORS[sector]!}`;
}

/** The dart thrown at a position, or null off the board. */
export function dartAt(at: Position): Dart | null {
  // Rounded before scoring, so the saved position always gives the saved field.
  const pos = { x: tenth(at.x), y: tenth(at.y) };
  const field = fieldAt(pos);
  return field && { field, pos };
}

const tenth = (mm: number) => Math.round(mm * 10) / 10 || 0;
