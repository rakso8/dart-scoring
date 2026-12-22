import { Page } from '../components/ui.tsx';
import { useNames, usePastMatches } from '../db/hooks.ts';
import { clockLabel, dateLabel, gameLabel, resultLabel } from '../lib/format.ts';
import { navigate, paths } from '../lib/router.ts';

export function MatchesScreen() {
  const matches = usePastMatches();
  const name = useNames();
  if (!matches || !name) return null;
  return (
    <Page title="Matches" back={{ label: 'Home', to: paths.home }}>
      {matches.length === 0 && <p className="dim">No matches yet.</p>}
      <div className="list">
        {matches.map((saved) => (
          <button key={saved.id} type="button" className="past" onClick={() => navigate(paths.pastMatch(saved.id))}>
            <span>
              <b>{saved.match.settings.players.map(name).join(', ')}</b>
              <small>{dateLabel(saved.createdAt)}, {clockLabel(saved.createdAt)} · {gameLabel(saved.match.settings)}</small>
              <small>{resultLabel(saved, name)}</small>
            </span>
            <em>›</em>
          </button>
        ))}
      </div>
    </Page>
  );
}
