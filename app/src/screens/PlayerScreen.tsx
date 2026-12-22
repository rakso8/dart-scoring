// One player: every dart they have thrown, and their statistics per kind of game.

import { useEffect, useMemo, useState } from 'react';
import { ask, Sheet } from '../components/Dialog.tsx';
import { RecordList } from '../components/Records.tsx';
import { HitSection, StatsTable } from '../components/Stats.tsx';
import { Choice, NameForm, Page } from '../components/ui.tsx';
import type { Player, SavedMatch } from '../db/db.ts';
import { usePastMatches, usePlayer } from '../db/hooks.ts';
import { removePlayer, renamePlayer } from '../db/repo.ts';
import { count } from '../lib/format.ts';
import { navigate, paths } from '../lib/router.ts';
import { hitsInAll } from '../stats/hits.ts';
import { soloRecords } from '../stats/records.ts';
import { playerStats, type GameFilter } from '../stats/stats.ts';

export function PlayerScreen({ id, kind }: { id: string; kind: GameFilter | undefined }) {
  const player = usePlayer(id);
  const matches = usePastMatches();
  useEffect(() => {
    if (player === null) navigate(paths.players, { replace: true });
  }, [player]);
  if (!player || !matches) return null;
  return <Profile player={player} matches={matches} kind={kind} />;
}

const won = (n: number, of: number) => (of === 0 ? '–' : `${n} of ${of}`);

function Profile({ player, matches, kind }: { player: Player; matches: SavedMatch[]; kind: GameFilter | undefined }) {
  const own = useMemo(() => matches.filter((m) => m.match.settings.players.includes(player.id)), [matches, player.id]);
  // Starts at the kind of game asked for, or played last.
  const latest = kind ?? (own.find((m) => m.status === 'finished') ?? own[0])?.match.settings;
  const [start, setStart] = useState(latest?.start ?? 501);
  const [out, setOut] = useState(latest?.out ?? 'double');
  const [editing, setEditing] = useState(false);
  const hits = useMemo(() => hitsInAll(own.map((m) => m.match), player.id), [own, player.id]);
  const stats = useMemo(() => playerStats(own, player.id, { start, out }), [own, player.id, start, out]);
  const records = useMemo(() => soloRecords(own, player.id, { start, out }), [own, player.id, start, out]);

  const openRecord = (match: SavedMatch) => {
    // The back button comes back to the same kind of game.
    navigate(paths.player(player.id, { start, out }), { replace: true });
    navigate(paths.pastMatch(match.id, player.id));
  };

  const remove = async () => {
    const yes = await ask({
      title: `Remove ${player.name}?`,
      message: 'Past matches stay. Add the same name again to get the player back.',
      yes: 'Remove',
      no: 'Cancel',
      danger: true,
    });
    if (yes) await removePlayer(player.id);
  };

  return (
    <Page title={player.name} back={{ label: 'Players', to: paths.players }}>
      <p className="dim">All darts in {count(own.length, 'match', 'matches')}</p>
      <HitSection hits={hits} />
      <div className="filters">
        <Choice label="Start from" value={start} options={[[501, '501'], [301, '301']]} onChange={setStart} />
        <Choice label="Finish on" value={out} options={[['single', 'Single out'], ['double', 'Double out']]} onChange={setOut} />
      </div>
      <h2 className="part">Solo records</h2>
      <RecordList records={records} kind={{ start, out }} onOpen={openRecord} />
      <h2 className="part">Statistics</h2>
      <StatsTable
        names={[]}
        stats={[stats]}
        first={[
          ['Matches finished', [String(stats.matches)]],
          ['Matches won', [won(stats.matchesWon, stats.matchesPlayed)]],
          ['Legs won', [won(stats.legsWon, stats.legsPlayed)]],
        ]}
      />
      <div className="bottom">
        <button type="button" onClick={() => setEditing(true)}>Edit player</button>
      </div>
      {editing && (
        <Sheet title="Edit player" top onClose={() => setEditing(false)}>
          <NameForm label="Name" initial={player.name} button="Save" onSave={async (name) => { await renamePlayer(player.id, name); setEditing(false); }} />
          <button type="button" className="danger" onClick={() => void remove()}>Remove player</button>
        </Sheet>
      )}
    </Page>
  );
}
