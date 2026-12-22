// The match: scores, board or number keys, and the visit being thrown.

import { useEffect, useRef, useState } from 'react';
import { Board, type Mark } from '../components/Board.tsx';
import { ask, Sheet, tell } from '../components/Dialog.tsx';
import { Keypad } from '../components/Keypad.tsx';
import { Digits, Letters } from '../components/Lettering.tsx';
import { RaceLine } from '../components/Records.tsx';
import type { SavedMatch } from '../db/db.ts';
import { useActiveMatch, useNames } from '../db/hooks.ts';
import { now, saveMatch } from '../db/repo.ts';
import { fieldValue, playMatch, type Dart, type LegResult, type Match } from '../game/index.ts';
import { PLAYER_COLORS } from '../lib/colors.ts';
import { count, fieldLabel, gameLabel } from '../lib/format.ts';
import { navigate, paths } from '../lib/router.ts';
import { useWakeLock } from '../lib/wakeLock.ts';
import { correct, enterDart, goOn, notThrown, openSession, undoDart, view, type Removed, type Session, type View } from '../match/session.ts';
import { liveHits } from '../stats/hits.ts';

const PAUSE_MS = 2000;

export function MatchScreen() {
  const saved = useActiveMatch();
  const names = useNames();
  // Changed to start over from what is saved, after a save that failed.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (saved === null) navigate(paths.home, { replace: true });
  }, [saved]);
  if (!saved || !names) return null;
  return <Play key={`${saved.id} ${attempt}`} saved={saved} names={names} onSaveFailed={() => setAttempt(attempt + 1)} />;
}

/** Puts darts on the screen at once and saves them in order behind it. */
function useSession(saved: SavedMatch, onSaveFailed: () => void) {
  const [session, setSession] = useState(() => openSession(saved.match));
  const latest = useRef(saved);
  const queue = useRef(Promise.resolve());
  const failed = useRef(false);

  const change = (next: Session) => {
    setSession(next);
    if (next.match === session.match) return;
    const previous = latest.current;
    const record = { ...previous, match: next.match, updatedAt: now() };
    latest.current = record;
    queue.current = queue.current.then(async () => {
      if (failed.current) return;
      try {
        await saveMatch(record, previous);
      } catch (error) {
        failed.current = true;
        await tell('The last dart was not saved', `${error instanceof Error ? error.message : String(error)} The match now shows what is saved.`);
        onSaveFailed();
      }
    });
  };
  return [session, change] as const;
}

const spelled = (removed: Removed[], name: (player: number) => string) =>
  removed.map(({ player, fields }) => `${name(player)}: ${fields.map(fieldLabel).join(', ')}`).join('\n');

function Play({ saved, names, onSaveFailed }: { saved: SavedMatch; names: (id: string) => string; onSaveFailed: () => void }) {
  const [session, change] = useSession(saved, onSaveFailed);
  const [keys, setKeys] = useState(false);
  const [hits, setHits] = useState(true);
  /** Someone else's darts are on the board, until the next dart. */
  const [peek, setPeek] = useState<number | null>(null);
  const [listOpen, setListOpen] = useState(false);
  /** The dart being corrected. */
  const [fixing, setFixing] = useState<{ visit: number; dart: number } | null>(null);
  useWakeLock();

  const { settings } = session.match;
  const solo = settings.players.length === 1;
  const name = (player: number) => names(settings.players[player]!);
  const v = view(session);
  const leg = playMatch(session.match).current;

  const counting = v.phase === 'pause' && !fixing && !listOpen;
  const goOnNow = () => change(goOn(session));
  const tick = useRef(goOnNow);
  useEffect(() => {
    tick.current = goOnNow;
  });
  useEffect(() => {
    if (!counting) return;
    const timer = setTimeout(() => tick.current(), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [counting, session]);

  const allowed = async (removed: Removed[]) =>
    removed.length === 0 ||
    ask({
      title: `Remove ${count(removed.reduce((n, r) => n + r.fields.length, 0), 'dart')}?`,
      message: `With this change the visit or leg ends earlier, so these can’t have been thrown:\n\n${spelled(removed, name)}`,
      yes: 'Remove',
      no: 'Cancel',
      danger: true,
    });

  const onDart = async (dart: Dart) => {
    if (!fixing) {
      const next = enterDart(session, dart);
      if (!next || !(await allowed(next.removed))) return;
      setPeek(null);
      change(next.session);
      return;
    }
    const next = correct(session, fixing.visit, fixing.dart, dart);
    if (!(await allowed(next.removed))) return;
    setFixing(null);
    setPeek(null);
    change(next.session);
    await askAboutShortVisits(next.session);
  };

  /** A correction can leave an earlier visit without all its darts. */
  const askAboutShortVisits = async (after: Session) => {
    for (let now = view(after); now.filling; now = view(after)) {
      const missing = await ask({
        title: `${name(now.player)} lacks ${count(now.dartsLeft, 'dart')}`,
        message: `Visit ${visitNumber(now.visit, settings.players.length)} no longer ends early. Enter the missing darts, or mark them as not thrown. Then they score 0.`,
        yes: 'Enter darts',
        no: 'Not thrown',
      });
      if (missing) return;
      after = notThrown(after);
      change(after);
    }
  };

  const shown = fixing ? leg.visits[fixing.visit]!.darts : v.darts;
  // While correcting, only the visit it is about.
  const mapShown = hits && !fixing && !keys;
  const who = peek ?? v.player;
  const visitShown = who === v.player && v.darts.length > 0 ? v.visit : undefined;
  let marks = shown.flatMap(({ pos }, i): Mark[] => (pos ? [{ pos, strong: !fixing || i === fixing.dart }] : []));
  if (mapShown) {
    const { older, latest } = liveHits(session.match, who, visitShown);
    marks = [...older.map((pos) => ({ pos, strong: false })), ...latest.map((pos) => ({ pos, strong: true }))];
  }
  const canThrow = fixing !== null || v.phase === 'throw';
  const pick = (visit: number, dart: number) => {
    setListOpen(false);
    setFixing({ visit, dart });
  };

  return (
    <div className="play">
      <div className="head">
        <button type="button" className="text" aria-label="Leave match" onClick={() => navigate(paths.home)}>
          ‹ {solo ? 'Solo' : settings.legsToWin === 1 ? 'One leg' : `Leg ${v.legNumber}, first to ${settings.legsToWin}`}
        </button>
        <span>{gameLabel(settings)}</span>
      </div>
      <Scores
        view={v} match={session.match} name={name} peek={mapShown ? peek : null}
        onPeek={mapShown ? (player) => setPeek(player === v.player ? null : player) : null}
      />
      <div className="target">
        {keys ? (
          <Keypad onEnter={canThrow ? (field) => void onDart({ field }) : null} />
        ) : (
          <Board marks={marks} onThrow={canThrow ? (dart) => void onDart(dart) : null} />
        )}
      </div>
      <div className="box">
        <div className="slots">
          {[0, 1, 2].map((i) =>
            shown[i] ? (
              <button key={i} type="button" className="slot" aria-label={`Correct ${fieldLabel(shown[i].field)}`} aria-pressed={fixing?.dart === i} onClick={() => pick(fixing?.visit ?? v.visit, i)}>
                {fieldLabel(shown[i].field)}
              </button>
            ) : <div key={i} className="slot empty" />,
          )}
        </div>
        <div className="info">
          {fixing ? (
            <>
              <span>{name(leg.visits[fixing.visit]!.player)}: replace <b>{fieldLabel(shown[fixing.dart]!.field)}</b></span>
              <button type="button" onClick={() => setFixing(null)}>Cancel</button>
            </>
          ) : (
            <>
              <span><Message view={v} leg={leg} solo={solo} name={name} /></span>
              {v.canUndo && <button type="button" onClick={() => setListOpen(true)}>Edit</button>}
              {v.filling && <button type="button" className="hot" onClick={() => change(notThrown(session))}>Not thrown</button>}
              {v.phase === 'pause' && (
                // The key restarts the bar together with the timer.
                <button type="button" className="hot next" onClick={goOnNow}>Next{counting && <i key={session.match.legs.length + leg.visits.length} style={{ animationDuration: `${PAUSE_MS}ms` }} />}</button>
              )}
              {v.phase === 'won' && (v.matchWinner === null
                ? <button type="button" className="hot" onClick={goOnNow}>Next leg</button>
                : <button type="button" className="hot" onClick={() => navigate(paths.result)}>Result</button>)}
            </>
          )}
        </div>
        {solo && <RaceLine match={session.match} over={v.phase === 'won'} />}
      </div>
      <div className="acts">
        <button type="button" disabled={!v.canUndo || fixing !== null} onClick={() => { setPeek(null); change(undoDart(session)); }}>Undo</button>
        <button type="button" aria-pressed={hits} disabled={keys || fixing !== null} onClick={() => { setPeek(null); setHits(!hits); }}>Hits</button>
        <button type="button" onClick={() => setKeys(!keys)}>{keys ? 'Board' : 'Numbers'}</button>
      </div>
      {listOpen && <DartList leg={leg} players={settings.players.length} name={name} onPick={pick} onClose={() => setListOpen(false)} />}
    </div>
  );
}

/** Each player's visits are counted from 1. */
const visitNumber = (visit: number, players: number) => Math.floor(visit / players) + 1;

function Message({ view: v, leg, solo, name }: { view: View; leg: LegResult; solo: boolean; name: (player: number) => string }) {
  if (v.phase === 'won') return <b>{v.matchWinner === null || solo ? 'Leg won' : `${name(v.matchWinner)} wins`}</b>;
  if (v.bust) return <><b>Bust.</b> Back to {leg.visits[v.visit]!.after}</>;
  if (v.phase === 'pause') return <b>{v.darts.reduce((sum, d) => sum + fieldValue(d.field), 0)} scored</b>;
  if (v.filling) return <>{count(v.dartsLeft, 'dart')} missing</>;
  if (v.checkout) return <>Finish <b>{v.checkout.map(fieldLabel).join(' ')}</b></>;
  return solo ? null : <span className="dim">{name(v.player)} to throw</span>;
}

/**
 * One or two players side by side. With more, the thrower is on the left and the others follow in order.
 * Tapping a player shows their hit map.
 */
function Scores({ view: v, match, name, peek, onPeek }: {
  view: View;
  match: Match;
  name: (player: number) => string;
  peek: number | null;
  onPeek: ((player: number) => void) | null;
}) {
  const { players, start, legsToWin } = match.settings;
  const many = players.length > 2;
  const panel = (i: number, big: boolean) => {
    const props = {
      className: `player${big ? ' on' : ''}${peek === i ? ' peek' : ''}`,
      'aria-label': `${name(i)}, ${v.remaining[i]} left`,
      style: { '--c': PLAYER_COLORS[i] },
    };
    const content = <>
      <div className="name">
        <Letters text={name(i)} size={2} />
        {legsToWin > 1 && <span className="won" aria-label={`${count(v.legsWon[i]!, 'leg')} won`}>{v.legsWon[i]}</span>}
      </div>
      <div className="bar"><i style={{ width: `${(v.remaining[i]! / start) * 100}%` }} /></div>
      <div className="number"><Digits value={v.remaining[i]!} size={big ? 15 : many ? 4 : 8} /></div>
    </>;
    // Alone, there is nobody else to look at.
    if (players.length === 1) return <div key={i} role="group" {...props}>{content}</div>;
    return (
      <button key={i} type="button" {...props} title="Show hits" aria-pressed={(peek ?? v.player) === i} disabled={!onPeek} onClick={() => onPeek?.(i)}>
        {content}
      </button>
    );
  };
  if (!many) return <div className={players.length === 1 ? 'hud one' : 'hud'}>{players.map((_, i) => panel(i, i === v.player))}</div>;
  const others = players.slice(1).map((_, k) => (v.player + k + 1) % players.length);
  return <div className="hud many">{panel(v.player, true)}<div className="stack">{others.map((i) => panel(i, false))}</div></div>;
}

/** Every dart of the leg, newest first. Tap one to correct it. */
function DartList({ leg, players, name, onPick, onClose }: {
  leg: LegResult;
  players: number;
  name: (player: number) => string;
  onPick: (visit: number, dart: number) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Tap a dart to correct it" onClose={onClose}>
      <ol className="darts">
        {[...leg.visits.entries()].reverse().map(([i, { player, darts, after, outcome }]) => (
          <li key={i}>
            <span className="who">{players > 1 && <b>{name(player)}</b>}<small>Visit {visitNumber(i, players)}</small></span>
            {[0, 1, 2].map((d) => darts[d]
              ? <button key={d} type="button" onClick={() => onPick(i, d)}>{fieldLabel(darts[d].field)}</button>
              : <span key={d} className="none">{outcome === 'done' ? '–' : ''}</span>)}
            <span className="left">{outcome === 'bust' ? 'Bust' : after}</span>
          </li>
        ))}
      </ol>
    </Sheet>
  );
}
