// The block letters and digits of the design, drawn in code so nothing is downloaded.

import { memo } from 'react';

// Rows of 5 pixels, two hex digits each, top to bottom.
const LETTERS: Record<string, string> = {
  '0': '0E11131519110E', '1': '040C040404040E', '2': '0E11010204081F', '3': '1F02040201110E', '4': '02060A121F0202',
  '5': '1F101E0101110E', '6': '0608101E11110E', '7': '1F010204080808', '8': '0E11110E11110E', '9': '0E11110F01020C',
  A: '0E11111F111111', B: '1E11111E11111E', C: '0E11101010110E', D: '1C12111111121C', E: '1F10101E10101F',
  F: '1F10101E101010', G: '0E11101711110F', H: '1111111F111111', I: '0E04040404040E', J: '0702020202120C',
  K: '11121418141211', L: '1010101010101F', M: '111B1515111111', N: '11111915131111', O: '0E11111111110E',
  P: '1E11111E101010', Q: '0E11111115120D', R: '1E11111E141211', S: '0F10100E01011E', T: '1F040404040404',
  U: '1111111111110E', V: '11111111110A04', W: '1111111515150A', X: '11110A040A1111', Y: '1111110A040404',
  Z: '1F01020408101F', Å: '04000E111F1111', Ä: '0A000E111F1111', Ö: '0A000E1111110E', Ü: '0A00111111110E',
  '-': '0000001F000000', '.': '00000000000404', "'": '04040800000000', ' ': '00000000000000',
};
// Rows of 3 pixels, one digit each.
const DIGITS = ['75557', '26222', '71747', '71717', '55711', '74717', '74757', '71111', '75757', '75717'];

function pixels(glyphs: number[][], columns: number): string {
  let path = '';
  glyphs.forEach((rows, i) =>
    rows.forEach((bits, y) => {
      for (let k = 0; k < columns; k++) {
        if ((bits >> (columns - 1 - k)) & 1) path += `M${i * (columns + 1) + k} ${y}h1v1h-1z`;
      }
    }),
  );
  return path;
}

/** Å, Ä, Ö and Ü have their own letters. Other accents are left out: É becomes E. */
function letter(char: string): string | undefined {
  return LETTERS[char] ?? LETTERS[char.normalize('NFD')[0]!];
}

interface Props {
  text: string;
  /** Size of one pixel of the lettering. */
  size: number;
}

/** Capital letters. Text with characters that aren't drawn, such as emoji, uses the normal font. */
export const Letters = memo(function Letters({ text, size }: Props) {
  const glyphs = [...text.normalize('NFC').toLocaleUpperCase('en')].map(letter);
  if (glyphs.includes(undefined)) {
    return <span className="plain" style={{ fontSize: size * 9, lineHeight: `${size * 7}px` }}>{text}</span>;
  }
  const rows = glyphs.map((hex) => hex!.match(/../g)!.map((h) => parseInt(h, 16)));
  return <Pixels text={text} path={pixels(rows, 5)} width={glyphs.length * 6 - 1} height={7} size={size} />;
});

/** The big score digits. */
export const Digits = memo(function Digits({ value, size }: { value: number; size: number }) {
  const text = String(value);
  const rows = [...text].map((d) => [...DIGITS[Number(d)]!].map(Number));
  return <Pixels text={text} path={pixels(rows, 3)} width={text.length * 4 - 1} height={5} size={size} />;
});

function Pixels({ text, path, width, height, size }: Props & { path: string; width: number; height: number }) {
  return (
    <svg
      className="pixels" role="img" aria-label={text} width={width * size} height={height * size}
      viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMid"
    >
      <path fill="currentColor" shapeRendering="crispEdges" d={path} />
    </svg>
  );
}
