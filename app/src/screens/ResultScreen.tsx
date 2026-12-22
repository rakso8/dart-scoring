import { useEffect } from 'react';
import { ask } from '../components/Dialog.tsx';
import { Digits, Letters } from '../components/Lettering.tsx';
import { Page } from '../components/ui.tsx';
import type { SavedMatch } from '../db/db.ts';
import { useActiveMatch, useNames, usePastMatch } from '../db/hooks.ts';
import { closeMatch, deleteMatch, startMatch } from '../db/repo.ts';
import { playMatch, rematch } from '../game/index.ts';
import { count, dateLabel, gameLabel, resultLabel } from '../lib/format.ts';
import { PLAYER_COLORS } from '../lib/colors.ts';
import { navigate, paths } from '../lib/router.ts';

/** Who won and by how many legs. A solo match shows the darts instead. */
function Result({ saved, name }: { saved: SavedMatch; name: (id: string) => string }) {
  const { settings } = saved.match;
  const { legs, legsWon } = playMatch(saved.match);
  const solo = settings.players.length === 1;
  const thrown = legs[0]!.visits.reduce((sum, visit) => sum + visit.countedDarts, 0);
  return (
    <>
      <p className="dim">
        {gameLabel(settings)}{!solo && `, first to ${count(settings.legsToWin, 'leg')}`} · {dateLabel(saved.createdAt)}
      </p>
      <ul className="legs">
        {settings.players.map((id, i) => (
          <li key={id} style={{ '--c': PLAYER_COLORS[i] }}>
            <Letters text={name(id)} size={3} />
            <Digits value={solo ? thrown : legsWon[i]!} size={8} />
            {solo ? <p className="dim">{count(thrown, 'dart').replace(/^\d+ /, '')}</p> : (
              <div className="bar"><i style={{ width: `${(legsWon[i]! / settings.legsToWin) * 100}%` }} /></div>
            )}
          </li>
        ))}
      </ul>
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
    <Page title={resultLabel(saved, name)} back={{ label: 'Correct a dart', to: paths.match }}>
      <Result saved={saved} name={name} />
      <div className="bottom pair">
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
    <Page title={resultLabel(saved, name)} back={{ label: 'Matches', to: paths.matches }}>
      <Result saved={saved} name={name} />
      <div className="bottom">
        <button type="button" className="danger" onClick={() => void remove()}>Delete match</button>
      </div>
    </Page>
  );
}
