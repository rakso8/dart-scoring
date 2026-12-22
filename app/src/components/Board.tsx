// The dartboard: to throw on (press, drag, release) or only to look at. 1 unit of the drawing is 1 mm.

import { memo, useMemo, useState, type PointerEvent } from 'react';
import { dartAt, RING, SECTORS } from '../board/board.ts';
import type { Dart, Position } from '../game/index.ts';
import { GHOST_COLOR } from '../lib/colors.ts';
import { count, fieldLabel } from '../lib/format.ts';

const VIEW = 228;

const point = (r: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
};
const segment = (inner: number, outer: number, i: number) => {
  const [from, to] = [i * 18 - 9, i * 18 + 9];
  return `M${point(outer, from)}A${outer} ${outer} 0 0 1 ${point(outer, to)}L${point(inner, to)}A${inner} ${inner} 0 0 0 ${point(inner, from)}Z`;
};

const Face = memo(function Face() {
  return (
    <>
      <circle r={RING.board} fill="#211a28" />
      {SECTORS.map((_, i) => (
        <g key={i}>
          <path fill={i % 2 ? '#f0dcb6' : '#4a3c55'} d={segment(RING.outerBull, RING.trebleInner, i) + segment(RING.treble, RING.doubleInner, i)} />
          <path fill={i % 2 ? '#3a9b8c' : '#d8563f'} d={segment(RING.trebleInner, RING.treble, i) + segment(RING.doubleInner, RING.double, i)} />
        </g>
      ))}
      <circle r={RING.outerBull} fill="#3a9b8c" />
      <circle r={RING.bull} fill="#d8563f" />
      {SECTORS.map((n, i) => {
        const [x, y] = point(196, i * 18).split(' ');
        return <text key={n} x={x} y={y}>{n}</text>;
      })}
    </>
  );
});

export interface Mark {
  pos: Position;
  kind: MarkKind;
}
/** The latest visit is big and yellow, older darts are small and white, and the ghost's are light blue. */
export type MarkKind = 'latest' | 'older' | 'ghost';

// Remembered, because there can be hundreds and the board redraws while you aim.
const Marks = memo(function Marks({ marks }: { marks: Mark[] }) {
  // Smaller when there are many, or a tight group hides the fields under it.
  const small = marks.length > 600 ? 2.2 : marks.length > 250 ? 2.8 : 3.4;
  const looks = {
    latest: { half: 7, fill: '#efb94f', strokeWidth: 3.2 },
    older: { half: small, fill: '#fff', strokeWidth: small / 2, fillOpacity: 0.8, strokeOpacity: 0.8 },
    ghost: { half: 6, fill: GHOST_COLOR, strokeWidth: 2 },
  };
  return marks.map(({ pos, kind }, i) => {
    const { half, ...look } = looks[kind];
    return <rect key={i} x={pos.x - half} y={pos.y - half} width={half * 2} height={half * 2} stroke="#211a28" {...look} />;
  });
});

const VIEW_BOX = `${-VIEW} ${-VIEW} ${VIEW * 2} ${VIEW * 2}`;

/** The board with darts on it, to look at. */
export function HitMap({ positions }: { positions: Position[] }) {
  const marks = useMemo(() => positions.map((pos): Mark => ({ pos, kind: 'older' })), [positions]);
  return (
    <svg className="board still" viewBox={VIEW_BOX} role="img" aria-label={`Hit map, ${count(marks.length, 'dart')}`}>
      <Face />
      <Marks marks={marks} />
    </svg>
  );
}

/** Sits above the finger, with the exact point in the middle. */
function Magnifier({ at, label }: { at: Position; label: string }) {
  const x = Math.max(-160, Math.min(160, at.x));
  const y = at.y - 104;
  const cross = `M${x - 13} ${y}h26M${x} ${y - 13}v26`;
  return (
    <g className="magnifier">
      <clipPath id="lens"><circle cx={x} cy={y} r="62" /></clipPath>
      <circle cx={x} cy={y} r="65" fill="#2b2233" stroke="#f7e9cd" strokeWidth="4" />
      <g clipPath="url(#lens)">
        <g transform={`translate(${x} ${y}) scale(2.6) translate(${-at.x} ${-at.y})`}>
          <use href="#face" />
          <use href="#latest" />
        </g>
      </g>
      <path d={cross} stroke="#000" strokeWidth="5" />
      <path d={cross} stroke="#fff" strokeWidth="2" />
      <rect x={x - 34} y={y + 42} width="68" height="30" rx="3" fill="#efb94f" />
      <text x={x} y={y + 58} className="aimed">{label}</text>
    </g>
  );
}

export function Board({ marks, onThrow }: { marks: Mark[]; onThrow: ((dart: Dart) => void) | null }) {
  const [aim, setAim] = useState<{ pointer: number; at: Position; dart: Dart | null } | null>(null);
  const others = useMemo(() => marks.filter((m) => m.kind !== 'latest'), [marks]);
  const latest = useMemo(() => marks.filter((m) => m.kind === 'latest'), [marks]);

  const read = (e: PointerEvent<SVGSVGElement>) => {
    const { left, top, width } = e.currentTarget.getBoundingClientRect();
    const mm = (px: number) => (px / width) * VIEW * 2 - VIEW;
    const at = { x: mm(e.clientX - left), y: mm(e.clientY - top) };
    return { pointer: e.pointerId, at, dart: dartAt(at) };
  };

  return (
    <svg
      className="board" viewBox={VIEW_BOX} role="img"
      aria-label="Dartboard. Press, drag and release to throw."
      onPointerDown={(e) => {
        if (!onThrow || aim || e.button !== 0) return;
        const next = read(e);
        if (!next.dart) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setAim(next);
      }}
      onPointerMove={(e) => aim?.pointer === e.pointerId && setAim(read(e))}
      onPointerUp={(e) => {
        if (aim?.pointer !== e.pointerId) return;
        const { dart } = read(e);
        setAim(null);
        if (dart) onThrow?.(dart);
      }}
      onPointerCancel={() => setAim(null)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* The magnifier leaves out older darts and the ghost's: they would hide the wires. */}
      <g id="face"><Face /></g>
      <Marks marks={others} />
      <g id="latest"><Marks marks={latest} /></g>
      {/* No dart: the finger is off the board, and letting go cancels. */}
      {aim?.dart && <Magnifier at={aim.dart.pos!} label={fieldLabel(aim.dart.field)} />}
    </svg>
  );
}
