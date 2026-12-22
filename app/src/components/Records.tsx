// Solo records: the list on the player screen, the one to beat, the line during a match, and what a match broke.

import { useMemo } from 'react';
import type { SavedMatch } from '../db/db.ts';
import { usePastMatches } from '../db/hooks.ts';
import type { Match } from '../game/index.ts';
import { count, gameLabel } from '../lib/format.ts';
import { newRecords, race, RECORD_KINDS, soloRecords, type RecordKind, type SoloRecords } from '../stats/records.ts';
import type { GameFilter } from '../stats/stats.ts';

const LABELS: Record<RecordKind, string> = {
  darts: 'Fewest darts',
  firstNine: 'Best first nine',
  checkout: 'Highest checkout',
  ton80s: 'Most 180s in a match',
};
const written = (kind: RecordKind, value: number) => (kind === 'firstNine' ? value.toFixed(1) : String(value));

/** One row per record. Tapping it opens the match. */
export function RecordList({ records, kind: game, onOpen }: { records: SoloRecords; kind: GameFilter; onOpen: (match: SavedMatch) => void }) {
  if (!records.darts) return <p className="dim">None yet for {gameLabel(game)}. Finish a solo match to set them.</p>;
  return (
    <div className="list records">
      {RECORD_KINDS.map((kind) => {
        const held = records[kind];
        if (!held) return <div key={kind}><em>{LABELS[kind]}</em><span>–</span></div>;
        return (
          <button key={kind} type="button" onClick={() => onOpen(held.match)}>
            <em>{LABELS[kind]}</em>
            <span>
              {/* In a finished leg every point has been scored, so the average follows from the darts. */}
              {kind === 'darts' && <small>average {((game.start / held.value) * 3).toFixed(1)}</small>}
              <b>{written(kind, held.value)}</b><em>›</em>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function RecordToBeat({ records: { darts } }: { records: SoloRecords }) {
  return <div className="row"><em>Record to beat</em><b>{darts ? count(darts.value, 'dart') : 'None yet'}</b></div>;
}

/** During a solo match: how it stands against the leg with the fewest darts. */
export function RaceLine({ match, over }: { match: Match; over: boolean }) {
  const past = usePastMatches();
  const { players, start, out } = match.settings;
  const player = players[0]!;
  const record = useMemo(() => past && soloRecords(past, player, { start, out }).darts, [past, player, start, out]);
  if (!record) return <small className="race">{record === null && 'No record to beat yet'}</small>;
  const { darts, ahead, reachable } = race(match, record);
  const state = over ? count(darts, 'dart')
    : !reachable ? 'Record out of reach'
    : ahead === 0 ? 'Level with your record'
    : `${count(Math.abs(ahead), 'point')} ${ahead > 0 ? 'ahead' : 'behind'}`;
  const named = over || (reachable && ahead !== 0);
  return <small className="race">{state} · {named && 'record '}{count(record.value, 'dart')}</small>;
}

/** On the result screen, right after a solo match. Nothing when no record was broken or equalled. */
export function NewRecords({ match, before }: { match: Match; before: SoloRecords }) {
  const found = newRecords(match, before);
  if (found.length === 0) return null;
  const broken = found.filter((r) => r.value !== r.previous).length;
  const first = before.darts === null;
  const title = first ? `Your first records for ${gameLabel(match.settings)}`
    : broken > 0 ? `New ${broken === 1 ? 'record' : 'records'}`
    : `${found.length === 1 ? 'Record' : 'Records'} equalled`;
  return (
    <section className="card notice">
      <h2>{title}</h2>
      <ul className="broken">
        {found.map(({ kind, value, previous }) => (
          <li key={kind}>
            <span>{LABELS[kind]}</span>
            {!first && <small>{previous === null ? 'your first' : value === previous ? 'equalled' : `was ${written(kind, previous)}`}</small>}
            <b>{written(kind, value)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}
