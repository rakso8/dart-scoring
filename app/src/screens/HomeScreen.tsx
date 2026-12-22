import { ask } from '../components/Dialog.tsx';
import { Letters } from '../components/Lettering.tsx';
import type { SavedMatch } from '../db/db.ts';
import { useActiveMatch, useBackupDue, useLastBackup, useNames, usePastMatches, usePlayers } from '../db/hooks.ts';
import { closeMatch } from '../db/repo.ts';
import { playMatch } from '../game/index.ts';
import { dateLabel, gameLabel, resultLabel } from '../lib/format.ts';
import { navigate, paths } from '../lib/router.ts';

function ActiveMatch({ saved, name }: { saved: SavedMatch; name: (id: string) => string }) {
  const { settings, legs } = saved.match;
  const { winner, current } = playMatch(saved.match);
  if (winner !== null) {
    return (
      <section className="card">
        <Letters text={resultLabel(saved, name)} size={3} />
        <p className="dim">{gameLabel(settings)}</p>
        <button type="button" className="main" onClick={() => navigate(paths.result)}>See result</button>
      </section>
    );
  }
  const abandon = async () => {
    const yes = await ask({
      title: 'Abandon this match?',
      message: 'The darts are kept, but you can’t play on.',
      yes: 'Abandon',
      no: 'Keep it',
      danger: true,
    });
    if (yes) await closeMatch();
  };
  return (
    <section className="card">
      <p className="dim">{settings.players.length === 1 ? 'Solo' : `Leg ${legs.length}`} · {gameLabel(settings)}</p>
      <ul className="scores">
        {settings.players.map((id, i) => (
          <li key={id}><span>{name(id)}</span><b>{current.remaining[i]}</b></li>
        ))}
      </ul>
      <button type="button" className="main" onClick={() => navigate(paths.match)}>Continue match</button>
      <button type="button" onClick={() => void abandon()}>Abandon</button>
    </section>
  );
}

export function HomeScreen() {
  const active = useActiveMatch();
  const name = useNames();
  const past = usePastMatches();
  const players = usePlayers();
  const backupDue = useBackupDue();
  const lastBackup = useLastBackup();
  if (active === undefined || !name || !past || !players) return null;
  return (
    <div className="page home">
      <h1><Letters text="Darts" size={8} /></h1>
      {active && <ActiveMatch saved={active} name={name} />}
      <button type="button" className={active ? '' : 'main'} onClick={() => navigate(paths.setup)}>New match</button>
      {backupDue && (
        <section className="card notice">
          <p>
            <b>Time for a backup.</b> Your matches are only on this phone.{' '}
            {lastBackup ? `The last backup is from ${dateLabel(lastBackup)}.` : 'There is no backup yet.'}
          </p>
          <button type="button" onClick={() => navigate(paths.backup)}>Back up</button>
        </section>
      )}
      <nav className="list">
        <button type="button" onClick={() => navigate(paths.matches)}>Past matches <em>{past.length} ›</em></button>
        <button type="button" onClick={() => navigate(paths.players)}>Players <em>{players.length} ›</em></button>
        <button type="button" onClick={() => navigate(paths.backup)}>Backup <em>›</em></button>
      </nav>
    </div>
  );
}
