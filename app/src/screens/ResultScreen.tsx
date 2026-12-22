import { useEffect, useMemo, useState } from 'react';
import { ask } from '../components/Dialog.tsx';
import { NewRecords } from '../components/Records.tsx';
import { HitSection, StatsTable } from '../components/Stats.tsx';
import { Choice, Page } from '../components/ui.tsx';
import type { SavedMatch } from '../db/db.ts';
import { useActiveMatch, useNames, usePastMatch, usePastMatches } from '../db/hooks.ts';
import { closeMatch, deleteMatch, startMatch } from '../db/repo.ts';
import { playMatch, rematch } from '../game/index.ts';
import { count, dateLabel, gameLabel, resultLabel } from '../lib/format.ts';
import { navigate, paths } from '../lib/router.ts';
import { hitsIn } from '../stats/hits.ts';
import { soloRecords } from '../stats/records.ts';
import { matchStats } from '../stats/stats.ts';

/** Beside the title: "3–1", the winner first, or the number of darts for solo. With more players the table shows the legs. */
function scoreLabel({ match }: SavedMatch): string | undefined {
  const { legsWon, winner } = playMatch(match);
  if (winner === null || legsWon.length > 2) return undefined;
  if (legsWon.length === 1) return count(matchStats(match, 0).bestLeg!, 'dart');
  return `${legsWon[winner]}–${legsWon[1 - winner]}`;
}

const EVERYONE = 'all';

/** Hit map and statistics. An abandoned match only has the hit map and the legs. */
function Result({ saved, name }: { saved: SavedMatch; name: (id: string) => string }) {
  const { match } = saved;
  const { players, legsToWin } = match.settings;
  const solo = players.length === 1;
  const [who, setWho] = useState(players[0]!);
  const hits = useMemo(() => hitsIn(match, who === EVERYONE ? null : who), [match, who]);
  const { winner, legsWon } = playMatch(match);
  return (
    <>
      <p className="dim">
        {gameLabel(match.settings)}{!solo && `, first to ${count(legsToWin, 'leg')}`} · {dateLabel(saved.createdAt)}
      </p>
      <HitSection hits={hits} />
      {!solo && (
        <Choice label="Whose darts" value={who} options={[...players.map((id): [string, string] => [id, name(id)]), [EVERYONE, 'All']]} onChange={setWho} />
      )}
      {(winner !== null || !solo) && (
        <StatsTable
          names={solo ? [] : players.map(name)}
          stats={winner === null ? null : players.map((_, i) => matchStats(match, i))}
          first={solo ? [] : [['Legs won', legsWon.map(String)]]}
        />
      )}
      {winner === null && <p className="dim">An abandoned match has no statistics.</p>}
    </>
  );
}

/** After the last dart. The match can still be corrected until this screen is closed. */
export function ResultScreen() {
  const saved = useActiveMatch();
  const past = usePastMatches();
  const name = useNames();
  const over = saved ? playMatch(saved.match).winner !== null : false;
  useEffect(() => {
    if (saved !== undefined && !over) navigate(saved ? paths.match : paths.home, { replace: true });
  }, [saved, over]);
  if (!saved || !past || !name || !over) return null;
  const { settings } = saved.match;
  const solo = settings.players.length === 1;

  const done = async () => {
    await closeMatch();
    navigate(paths.home, { replace: true });
  };
  const again = async () => {
    await startMatch(rematch(saved.match).settings);
    navigate(paths.match, { replace: true });
  };
  return (
    <Page title={resultLabel(saved, name)} aside={scoreLabel(saved)} back={{ label: 'Correct a dart', to: paths.match }}>
      {solo && <NewRecords match={saved.match} before={soloRecords(past.filter((m) => m.id !== saved.id), settings.players[0]!, settings)} />}
      <Result saved={saved} name={name} />
      <div className="bottom pair stay">
        <button type="button" onClick={() => void done()}>Done</button>
        <button type="button" className="main" onClick={() => void again()}>{solo ? 'Play again' : 'Rematch'}</button>
      </div>
    </Page>
  );
}

/** `from`: opened from this player's records. */
export function PastMatchScreen({ id, from }: { id: string; from: string | undefined }) {
  const saved = usePastMatch(id);
  const name = useNames();
  const settings = saved?.match.settings;
  // Kept for after deleting, when the match is gone.
  const [kind, setKind] = useState(settings);
  if (settings && !kind) setKind(settings);
  const back = from ? paths.player(from, kind) : paths.matches;
  useEffect(() => {
    if (saved === null) navigate(back, { replace: true });
  }, [saved, back]);
  if (!saved || !name) return null;

  const remove = async () => {
    const yes = await ask({
      title: 'Delete this match?',
      message: 'All its darts are deleted. This can’t be undone.',
      yes: 'Delete',
      no: 'Cancel',
      danger: true,
    });
    if (yes) await deleteMatch(id);
  };
  return (
    <Page title={resultLabel(saved, name)} aside={scoreLabel(saved)} back={{ label: from ? name(from) : 'Matches', to: back }}>
      <Result saved={saved} name={name} />
      <div className="bottom">
        <button type="button" className="danger" onClick={() => void remove()}>Delete match</button>
      </div>
    </Page>
  );
}
