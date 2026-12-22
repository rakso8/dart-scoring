import { useEffect, useMemo, useState } from 'react';
import { ask } from '../components/Dialog.tsx';
import { HitSection, StatsTable } from '../components/Stats.tsx';
import { Choice, Page } from '../components/ui.tsx';
import type { SavedMatch } from '../db/db.ts';
import { useActiveMatch, useNames, usePastMatch } from '../db/hooks.ts';
import { closeMatch, deleteMatch, startMatch } from '../db/repo.ts';
import { playMatch, rematch } from '../game/index.ts';
import { count, dateLabel, gameLabel, resultLabel } from '../lib/format.ts';
import { navigate, paths } from '../lib/router.ts';
import { hitsIn } from '../stats/hits.ts';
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
  const name = useNames();
  const over = saved ? playMatch(saved.match).winner !== null : false;
  useEffect(() => {
    if (saved !== undefined && !over) navigate(saved ? paths.match : paths.home, { replace: true });
  }, [saved, over]);
  if (!saved || !name || !over) return null;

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
      <Result saved={saved} name={name} />
      <div className="bottom pair stay">
        <button type="button" onClick={() => void done()}>Done</button>
        <button type="button" className="main" onClick={() => void again()}>{saved.match.settings.players.length === 1 ? 'Play again' : 'Rematch'}</button>
      </div>
    </Page>
  );
}

export function PastMatchScreen({ id }: { id: string }) {
  const saved = usePastMatch(id);
  const name = useNames();
  useEffect(() => {
    if (saved === null) navigate(paths.matches, { replace: true });
  }, [saved]);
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
    <Page title={resultLabel(saved, name)} aside={scoreLabel(saved)} back={{ label: 'Matches', to: paths.matches }}>
      <Result saved={saved} name={name} />
      <div className="bottom">
        <button type="button" className="danger" onClick={() => void remove()}>Delete match</button>
      </div>
    </Page>
  );
}
