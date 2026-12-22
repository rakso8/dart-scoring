import { useState } from 'react';
import { ask, Sheet } from '../components/Dialog.tsx';
import { NameForm, Page } from '../components/ui.tsx';
import type { Player } from '../db/db.ts';
import { usePlayers } from '../db/hooks.ts';
import { addPlayer, removePlayer, renamePlayer } from '../db/repo.ts';
import { paths } from '../lib/router.ts';

export function PlayersScreen() {
  const players = usePlayers();
  const [open, setOpen] = useState<Player | 'new' | null>(null);
  if (!players) return null;
  const close = () => setOpen(null);

  const remove = async (player: Player) => {
    const yes = await ask({
      title: `Remove ${player.name}?`,
      message: 'Past matches stay. Add the same name again to get the player back.',
      yes: 'Remove',
      no: 'Cancel',
      danger: true,
    });
    if (!yes) return;
    await removePlayer(player.id);
    close();
  };

  return (
    <Page title="Players" back={{ label: 'Home', to: paths.home }}>
      {players.length === 0 && <p className="dim">No players yet.</p>}
      <div className="list">
        {players.map((p) => <button key={p.id} type="button" onClick={() => setOpen(p)}>{p.name} <em>›</em></button>)}
      </div>
      <button type="button" className="main" onClick={() => setOpen('new')}>Add player</button>
      {open === 'new' && (
        <Sheet title="Add player" top onClose={close}>
          <NameForm label="Name" button="Add player" onSave={async (name) => { await addPlayer(name); close(); }} />
        </Sheet>
      )}
      {open !== null && open !== 'new' && (
        <Sheet title="Player" top onClose={close}>
          <NameForm label="Name" initial={open.name} button="Save" onSave={async (name) => { await renamePlayer(open.id, name); close(); }} />
          <button type="button" className="danger" onClick={() => void remove(open)}>Remove player</button>
        </Sheet>
      )}
    </Page>
  );
}
