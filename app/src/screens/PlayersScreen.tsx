import { useState } from 'react';
import { Sheet } from '../components/Dialog.tsx';
import { NameForm, Page } from '../components/ui.tsx';
import { usePlayers } from '../db/hooks.ts';
import { addPlayer } from '../db/repo.ts';
import { navigate, paths } from '../lib/router.ts';

export function PlayersScreen() {
  const players = usePlayers();
  const [adding, setAdding] = useState(false);
  if (!players) return null;
  const close = () => setAdding(false);

  return (
    <Page title="Players" back={{ label: 'Home', to: paths.home }}>
      {players.length === 0 && <p className="dim">No players yet.</p>}
      <div className="list">
        {players.map((p) => <button key={p.id} type="button" onClick={() => navigate(paths.player(p.id))}>{p.name} <em>›</em></button>)}
      </div>
      <button type="button" className="main" onClick={() => setAdding(true)}>Add player</button>
      {adding && (
        <Sheet title="Add player" top onClose={close}>
          <NameForm label="Name" button="Add player" onSave={async (name) => { await addPlayer(name); close(); }} />
        </Sheet>
      )}
    </Page>
  );
}
