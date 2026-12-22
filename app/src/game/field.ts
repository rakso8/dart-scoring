// The fields of a dartboard and what they are worth.

type Sector =
  | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
  | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20;

/** 'S20' single, 'D20' double, 'T20' treble, '25' outer bull, 'BULL' inner bull. */
export type Field = `${'S' | 'D' | 'T'}${Sector}` | '25' | 'BULL' | 'MISS';

/** Millimetres from the centre of the board: x to the right, y downwards. */
export interface Position {
  x: number;
  y: number;
}

/** One dart, whether it came from a tap, a button or later a camera. */
export interface Dart {
  field: Field;
  /** Missing when the dart was entered with a button. */
  pos?: Position;
}

export function isField(value: unknown): value is Field {
  return (
    typeof value === 'string' &&
    (value === '25' || value === 'BULL' || value === 'MISS' || /^[SDT]([1-9]|1\d|20)$/.test(value))
  );
}

export function fieldValue(field: Field): number {
  if (field === 'MISS') return 0;
  if (field === '25') return 25;
  if (field === 'BULL') return 50;
  const times = field[0] === 'T' ? 3 : field[0] === 'D' ? 2 : 1;
  return times * Number(field.slice(1));
}

/** The inner bull counts as double 25. */
export function isDouble(field: Field): boolean {
  return field === 'BULL' || field[0] === 'D';
}
