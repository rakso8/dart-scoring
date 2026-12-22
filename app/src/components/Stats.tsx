// The hit map and the table of statistics, for one match or for a player.

import { HitMap } from './Board.tsx';
import { count } from '../lib/format.ts';
import type { Hits } from '../stats/hits.ts';
import type { Stats } from '../stats/stats.ts';

export function HitSection({ hits: { positions, without } }: { hits: Hits }) {
  const parts = [
    ...(positions.length > 0 ? [count(positions.length, 'dart')] : []),
    ...(without > 0 ? [`${count(without, 'dart')} from number keys not shown`] : []),
  ];
  return (
    <section className="hits">
      <HitMap positions={positions} />
      <small>{parts.join(' · ') || 'No darts yet'}</small>
    </section>
  );
}

const NONE = '–';
const whole = (n: number | null) => (n === null ? NONE : String(n));
const oneDecimal = (n: number | null) => (n === null ? NONE : n.toFixed(1));
/** How often, or a dash when there are no visits to count in. */
const times = (n: number, { highestVisit }: Stats) => (highestVisit === null ? NONE : String(n));

const ROWS: [string, (stats: Stats) => string][] = [
  ['Average', (s) => oneDecimal(s.average)],
  ['First nine', (s) => oneDecimal(s.firstNine)],
  ['Highest visit', (s) => whole(s.highestVisit)],
  ['100+', (s) => times(s.tons, s)],
  ['140+', (s) => times(s.ton40s, s)],
  ['180', (s) => times(s.ton80s, s)],
  ['Highest checkout', (s) => whole(s.highestCheckout)],
  ['Best leg, darts', (s) => whole(s.bestLeg)],
];

/** One column per player. Without `names` there is no heading, and without `stats` only the `first` rows. */
export function StatsTable({ names, stats, first }: { names: string[]; stats: Stats[] | null; first: [string, string[]][] }) {
  const rows = [...first, ...(stats ? ROWS.map(([label, value]): [string, string[]] => [label, stats.map(value)]) : [])];
  return (
    <table className="stats">
      {names.length > 0 && (
        <thead>
          <tr><td />{names.map((name, i) => <th key={i} scope="col">{name}</th>)}</tr>
        </thead>
      )}
      <tbody>
        {rows.map(([label, values]) => (
          <tr key={label}><th scope="row">{label}</th>{values.map((value, i) => <td key={i}>{value}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
