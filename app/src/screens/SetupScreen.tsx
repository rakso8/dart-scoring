import { useState } from 'react';
import { ask, Sheet } from '../components/Dialog.tsx';
import { RecordToBeat } from '../components/Records.tsx';
import { Choice, NameForm, Page } from '../components/ui.tsx';
import type { Player, SavedMatch } from '../db/db.ts';
import { useActiveMatch, useLastSettings, usePastMatches, usePlayers } from '../db/hooks.ts';
import { addPlayer, closed, startMatch } from '../db/repo.ts';
import { MAX_LEGS, MAX_PLAYERS, playMatch, type MatchSettings, type OutRule, type StartScore } from '../game/index.ts';
import { navigate, paths } from '../lib/router.ts';
import { soloRecords } from '../stats/records.ts';

function PlayerPicker({ players, onPick, onClose }: { players: Player[]; onPick: (id: string) => void; onClose: () => void }) {
  return (
    <Sheet title="Choose player" top onClose={onClose}>
      {players.length > 0 && (
        <div className="list">
          {players.map((p) => <button key={p.id} type="button" onClick={() => onPick(p.id)}>{p.name}</button>)}
        </div>
      )}
      <NameForm label="New player" button="Add player" onSave={async (name) => onPick((await addPlayer(name)).id)} />
    </Sheet>
  );
}

function SetupForm({ players, last, past, unfinished }: {
  players: Player[];
  last: MatchSettings | null;
  past: SavedMatch[];
  unfinished: boolean;
}) {
  const [solo, setSolo] = useState(last?.players.length === 1);
  const [start, setStart] = useState<StartScore>(last?.start ?? 501);
  const [out, setOut] = useState<OutRule>(last?.out ?? 'double');
  const [legsToWin, setLegs] = useState(last?.legsToWin ?? 1);
  const [chosen, setChosen] = useState<string[]>(last?.players ?? []);
  /** Off for every new match. */
  const [ghost, setGhost] = useState(false);
  const [picking, setPicking] = useState(false);

  // Removed players drop out by themselves.
  const order = chosen.flatMap((id) => players.find((p) => p.id === id) ?? []).slice(0, solo ? 1 : MAX_PLAYERS);
  const records = solo && order[0] ? soloRecords(past, order[0].id, { start, out }) : null;
  const ghostOn = ghost && !!records?.darts;
  const enough = order.length >= (solo ? 1 : 2);

  const pick = (id: string) => {
    setChosen(solo ? [id, ...chosen.filter((c) => c !== id)] : [...order.map((p) => p.id), id]);
    setPicking(false);
  };
  const moveUp = (i: number) => setChosen(order.map((p) => p.id).with(i - 1, order[i]!.id).with(i, order[i - 1]!.id));

  const begin = async () => {
    if (unfinished) {
      const yes = await ask({
        title: 'Abandon the other match?',
        message: 'There is an unfinished match. Starting a new one abandons it. The darts are kept, but you can’t play on.',
        yes: 'Start new match',
        no: 'Cancel',
        danger: true,
      });
      if (!yes) return;
    }
    await startMatch({ start, out, legsToWin: solo ? 1 : legsToWin, players: order.map((p) => p.id) }, { ghost: ghostOn });
    navigate(paths.match, { replace: true });
  };

  return (
    <Page title="New match" back={{ label: 'Home', to: paths.home }}>
      <Choice label="Kind of match" value={solo ? 'solo' : 'versus'} options={[['versus', 'Versus'], ['solo', 'Solo']]} onChange={(v) => setSolo(v === 'solo')} />
      <div className="field">
        <span>Start from</span>
        <Choice label="Start from" value={start} options={[[501, '501'], [301, '301']]} onChange={setStart} />
      </div>
      <div className="field">
        <span>Finish on</span>
        <Choice label="Finish on" value={out} options={[['single', 'Single out'], ['double', 'Double out']]} onChange={setOut} />
      </div>
      <div className="field">
        <span>{solo ? 'Player' : 'Throwing order'}</span>
        <ul className="order">
          {order.map((p, i) => (
            <li key={p.id}>
              <span>{!solo && <em>{i + 1}</em>}{p.name}</span>
              {solo ? (
                <button type="button" onClick={() => setPicking(true)}>Change</button>
              ) : (
                <>
                  {i > 0 && <button type="button" aria-label={`Move ${p.name} up`} onClick={() => moveUp(i)}>↑</button>}
                  <button type="button" aria-label={`Take ${p.name} out`} onClick={() => setChosen(order.filter((o) => o !== p).map((o) => o.id))}>×</button>
                </>
              )}
            </li>
          ))}
          {order.length < (solo ? 1 : MAX_PLAYERS) && (
            <li className="add"><button type="button" onClick={() => setPicking(true)}>{solo ? 'Choose player' : 'Add player'}<span>+</span></button></li>
          )}
        </ul>
      </div>
      {records && (
        <div>
          <div className="row">
            <span>
              Play against ghost
              {!records.darts && <small>No record for this game yet</small>}
            </span>
            <button type="button" aria-label="Play against ghost" aria-pressed={ghostOn} disabled={!records.darts} onClick={() => setGhost(!ghostOn)}>
              {ghostOn ? 'On' : 'Off'}
            </button>
          </div>
          <RecordToBeat records={records} />
        </div>
      )}
      {!solo && (
        <div className="stepper">
          <span>Legs, first to</span>
          <button type="button" aria-label="Fewer legs" disabled={legsToWin <= 1} onClick={() => setLegs(legsToWin - 1)}>−</button>
          <output>{legsToWin}</output>
          <button type="button" aria-label="More legs" disabled={legsToWin >= MAX_LEGS} onClick={() => setLegs(legsToWin + 1)}>+</button>
        </div>
      )}
      <div className="bottom">
        {!enough && <p className="dim">{solo ? 'Choose a player to start.' : 'Add at least two players to start.'}</p>}
        <button type="button" className="main" disabled={!enough} onClick={() => void begin()}>Start match</button>
      </div>
      {picking && (
        <PlayerPicker players={players.filter((p) => !order.includes(p))} onPick={pick} onClose={() => setPicking(false)} />
      )}
    </Page>
  );
}

export function SetupScreen() {
  const players = usePlayers();
  const last = useLastSettings();
  const active = useActiveMatch();
  const past = usePastMatches();
  if (!players || !past || last === undefined || active === undefined) return null;
  const won = active !== null && playMatch(active.match).winner !== null;
  const unfinished = active !== null && !won && active.match.legs[0]!.visits.length > 0;
  // A match that is won but still open is finished by starting the next one, so its record counts here.
  return <SetupForm players={players} last={last} past={won ? [...past, closed(active)] : past} unfinished={unfinished} />;
}
