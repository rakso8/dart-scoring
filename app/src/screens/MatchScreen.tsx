// The match: scores, board or number keys, and the visit being thrown.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Board, type Mark } from '../components/Board.tsx';
import { ask, Sheet, tell } from '../components/Dialog.tsx';
import { Keypad } from '../components/Keypad.tsx';
import { Digits, Letters } from '../components/Lettering.tsx';
import { RaceLine } from '../components/Records.tsx';
import type { SavedMatch } from '../db/db.ts';
import { useActiveMatch, useNames, usePastMatches } from '../db/hooks.ts';
import { now, saveMatch } from '../db/repo.ts';
import { fieldValue, playMatch, type Dart, type LegResult, type Match } from '../game/index.ts';
import { GHOST_COLOR, PLAYER_COLORS } from '../lib/colors.ts';
import { count, fieldLabel, gameLabel } from '../lib/format.ts';
import { navigate, paths } from '../lib/router.ts';
import { useWakeLock } from '../lib/wakeLock.ts';
import { ghostAt, type Ghost } from '../match/ghost.ts';
import { correct, enterDart, goOn, notThrown, openSession, undoDart, view, type Removed, type Session, type View } from '../match/session.ts';
import { liveHits } from '../stats/hits.ts';
import { race, soloRecords, type Held } from '../stats/records.ts';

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
  const props = { saved, names, onSaveFailed: () => setAttempt(attempt + 1) };
  const key = `${saved.id} ${attempt}`;
  return saved.match.settings.players.length === 1 ? <Solo key={key} {...props} /> : <Play key={key} {...props} record={null} />;
}

interface PlayProps {
  saved: SavedMatch;
  names: (id: string) => string;
  onSaveFailed: () => void;
}

/** Finds the leg to play against. It can change or go during the match, when its match is deleted or a backup is merged. */
function Solo(props: PlayProps) {
  const past = usePastMatches();
  const { players, start, out } = props.saved.match.settings;
  const player = players[0]!;
  const record = useMemo(() => past && soloRecords(past, player, { start, out }).darts, [past, player, start, out]);
  if (record === undefined) return null;
  return <Play {...props} record={record} />;
}

/** Puts darts on the screen at once and saves them in order behind it. */
function useSession(saved: SavedMatch, onSaveFailed: () => void) {
  const [session, setSession] = useState(() => openSession(saved.match));
  const [ghostOn, setGhostOn] = useState(saved.ghost === true);
  const latest = useRef(saved);
  const queue = useRef(Promise.resolve());
  const failed = useRef(false);

  const save = (changed: Pick<SavedMatch, 'match'> | Pick<SavedMatch, 'ghost'>) => {
    const previous = latest.current;
    const record = { ...previous, ...changed, updatedAt: now() };
    latest.current = record;
    queue.current = queue.current.then(async () => {
      if (failed.current) return;
      try {
        await saveMatch(record, previous);
      } catch (error) {
        failed.current = true;
        await tell('The last change was not saved', `${error instanceof Error ? error.message : String(error)} The match now shows what is saved.`);
        onSaveFailed();
      }
    });
  };
  const change = (next: Session) => {
    setSession(next);
    if (next.match !== session.match) save({ match: next.match });
  };
  const toggleGhost = () => {
    setGhostOn(!ghostOn);
    save({ ghost: !ghostOn });
  };
  return { session, change, ghostOn, toggleGhost };
}

const spelled = (removed: Removed[], name: (player: number) => string) =>
  removed.map(({ player, fields }) => `${name(player)}: ${fields.map(fieldLabel).join(', ')}`).join('\n');

/** `record`: the leg to play against, solo only. */
function Play({ saved, names, onSaveFailed, record }: PlayProps & { record: Held | null }) {
  const { session, change, ghostOn, toggleGhost } = useSession(saved, onSaveFailed);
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
  const ghost = ghostOn && record ? ghostAt(record.match.match, race(session.match, record).darts) : null;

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
  let marks = shown.flatMap(({ pos }, i): Mark[] => (pos ? [{ pos, kind: !fixing || i === fixing.dart ? 'latest' : 'older' }] : []));
  if (mapShown) {
    const { older, latest } = liveHits(session.match, who, visitShown);
    marks = [...older.map((pos): Mark => ({ pos, kind: 'older' })), ...latest.map((pos): Mark => ({ pos, kind: 'latest' }))];
  }
  // Like the player's own latest visit: gone at the start of the next one when the hits are hidden.
  if (ghost && !fixing && (hits || v.darts.length > 0)) {
    marks.push(...ghost.darts.flatMap((dart): Mark[] => (dart?.pos ? [{ pos: dart.pos, kind: 'ghost' }] : [])));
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
        view={v} match={session.match} name={name} ghost={ghost} peek={mapShown ? peek : null}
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
        {solo && <RaceLine match={session.match} record={record} over={v.phase === 'won'} ghostDone={ghost?.status === 'finished'} />}
      </div>
      <div className="acts">
        <button type="button" disabled={!v.canUndo || fixing !== null} onClick={() => { setPeek(null); change(undoDart(session)); }}>Undo</button>
        <button type="button" aria-pressed={hits} disabled={keys || fixing !== null} onClick={() => { setPeek(null); setHits(!hits); }}>Hits</button>
        {solo && <button type="button" aria-pressed={ghost !== null} disabled={!record} onClick={toggleGhost}>Ghost</button>}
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
 * Tapping a player shows their hit map. Solo, the ghost has the other side.
 */
function Scores({ view: v, match, name, ghost, peek, onPeek }: {
  view: View;
  match: Match;
  name: (player: number) => string;
  ghost: Ghost | null;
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
  if (!many) {
    return (
      <div className={players.length === 1 && !ghost ? 'hud one' : 'hud'}>
        {players.map((_, i) => panel(i, i === v.player))}
        {ghost && <GhostPanel ghost={ghost} start={start} />}
      </div>
    );
  }
  const others = players.slice(1).map((_, k) => (v.player + k + 1) % players.length);
  return <div className="hud many">{panel(v.player, true)}<div className="stack">{others.map((i) => panel(i, false))}</div></div>;
}

/** Its darts are written out too: those from the number keys can't be drawn on the board. */
function GhostPanel({ ghost: { remaining, darts, status }, start }: { ghost: Ghost; start: number }) {
  return (
    <div className="player ghost" role="group" aria-label={`Ghost, ${remaining} left`} style={{ '--c': GHOST_COLOR }}>
      <div className="name"><Letters text="Ghost" size={2} /></div>
      <div className="bar"><i style={{ width: `${(remaining / start) * 100}%` }} /></div>
      <div className="number"><Digits value={remaining} size={8} /></div>
      <div className="thrown">{darts.map((dart, i) => <span key={i}>{dart ? fieldLabel(dart.field) : '–'}</span>)}</div>
      {status !== 'playing' && <div className="thrown">{status === 'bust' ? 'Bust' : 'Finished'}</div>}
    </div>
  );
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
