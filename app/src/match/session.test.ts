import { describe, expect, test } from 'vitest';
import { createMatch, type Field, type MatchSettings } from '../game/index.ts';
import { written } from '../game/testing.ts';
import { correct, enterDart, goOn, notThrown, openSession, undoDart, view, type Session } from './session.ts';

const start = (over: Partial<MatchSettings> = {}): Session =>
  openSession(createMatch({ start: 301, out: 'double', legsToWin: 1, players: ['ann', 'bo'], ...over }));

/** Throw darts and skip every pause, except after the last dart. */
const play = (session: Session, text: string): Session =>
  text.split(/[\s/]+/).filter(Boolean).reduce((s, field) => {
    const { session: next, removed } = enterDart(view(s).phase === 'pause' ? goOn(s) : s, { field: field as Field })!;
    expect(removed).toEqual([]);
    return next;
  }, session);
const fix = (s: Session, visit: number, dart: number, field: Field) => correct(s, visit, dart, { field });

// Both on 40, Ann throws.
const TO_40 = 'T20 T20 T20/T20 T20 T20/T20 S20 S1/T20 S20 S1/';

describe('the pause after a visit', () => {
  test('starts on the third dart, ignores darts, and ends with Next', () => {
    const open = play(start(), 'S20 S20');
    expect(view(open)).toMatchObject({ phase: 'throw', player: 0, dartsLeft: 1, remaining: [261, 301] });
    const paused = play(open, 'S20');
    expect(view(paused)).toMatchObject({ phase: 'pause', player: 0, visit: 0, bust: false, remaining: [241, 301] });
    expect(view(paused).darts).toHaveLength(3);
    expect(enterDart(paused, { field: 'S1' })).toBeNull();
    expect(view(goOn(paused))).toMatchObject({ phase: 'throw', player: 1, visit: 1, darts: [], dartsLeft: 3 });
  });

  test('starts at once on a bust', () => {
    expect(view(play(start(), `${TO_40}T20`))).toMatchObject({ phase: 'pause', player: 0, bust: true, remaining: [40, 40] });
  });

  test('is stopped by undo', () => {
    expect(view(undoDart(play(start(), 'S20 S20 S20')))).toMatchObject({ phase: 'throw', player: 0, dartsLeft: 1 });
  });

  test('goes on after a correction, unless the visit is no longer over', () => {
    const paused = play(start(), 'S20 S20 S20');
    expect(view(fix(paused, 0, 1, 'T20').session)).toMatchObject({ phase: 'pause', visit: 0, remaining: [201, 301] });
    const bust = play(start(), `${TO_40}T20`);
    expect(view(fix(bust, 4, 0, 'S20').session)).toMatchObject({ phase: 'throw', player: 0, dartsLeft: 2, filling: false });
  });

  test('is gone after opening the app again', () => {
    const { match } = play(start(), 'S20 S20 S20');
    expect(view(openSession(match))).toMatchObject({ phase: 'throw', player: 1 });
  });
});

describe('legs', () => {
  const won = play(start({ legsToWin: 2 }), `${TO_40}D20`);

  test('a won leg waits for Next leg, and the next player starts', () => {
    expect(view(won)).toMatchObject({ phase: 'won', legNumber: 1, legWinner: 0, matchWinner: null, legsWon: [1, 0] });
    expect(enterDart(won, { field: 'S1' })).toBeNull();
    const next = goOn(won);
    expect(view(next)).toMatchObject({
      phase: 'throw', legNumber: 2, player: 1, remaining: [301, 301], darts: [], dartsLeft: 3, legsWon: [1, 0], legWinner: null,
    });
    expect(view(play(next, 'S20'))).toMatchObject({ legNumber: 2, player: 1, remaining: [301, 281] });
  });

  test('undo in an empty new leg takes back the winning dart', () => {
    expect(view(undoDart(goOn(won)))).toMatchObject({ phase: 'throw', legNumber: 1, player: 0, remaining: [40, 40] });
  });

  test('undoing the first dart of a leg leaves that leg ready to start', () => {
    expect(view(undoDart(play(goOn(won), 'S20')))).toMatchObject({ phase: 'throw', legNumber: 2, player: 1, dartsLeft: 3 });
  });

  test('the leg before can be corrected until the first dart', () => {
    expect(view(fix(goOn(won), 4, 0, 'D10').session)).toMatchObject({ phase: 'throw', legNumber: 1, player: 0, dartsLeft: 2 });
    expect(view(fix(goOn(won), 0, 0, 'S20').session)).toMatchObject({ phase: 'throw', legNumber: 1, player: 0 });
  });

  test('the last leg ends the match', () => {
    const over = play(start(), `${TO_40}D20`);
    expect(view(over)).toMatchObject({ phase: 'won', matchWinner: 0 });
    expect(view(goOn(over))).toMatchObject({ phase: 'won', matchWinner: 0 });
    expect(view(undoDart(over))).toMatchObject({ phase: 'throw', matchWinner: null });
  });
});

describe('an earlier visit that lacks darts', () => {
  // Ann's bust becomes S4 after Bo has thrown.
  const short = fix(play(start(), `${TO_40}T20/S20`), 4, 0, 'S4').session;

  test('is shown until it is filled, with a pause, and then the turn goes back', () => {
    expect(view(short)).toMatchObject({ player: 0, visit: 4, dartsLeft: 2, filling: true, checkout: null, remaining: [36, 20] });
    const filled = play(short, 'S4 S4');
    expect(view(filled)).toMatchObject({ phase: 'pause', visit: 4 });
    expect(view(goOn(filled))).toMatchObject({ player: 1, visit: 5, dartsLeft: 2, filling: false });
  });

  test('can be marked not thrown', () => {
    expect(view(notThrown(short))).toMatchObject({ phase: 'throw', player: 1, visit: 5, dartsLeft: 2 });
  });

  test('can remove the darts after it', () => {
    const { session, removed } = enterDart(short, { field: 'D18' })!;
    expect(removed).toEqual([{ player: 1, fields: ['S20'] }]);
    expect(view(session)).toMatchObject({ phase: 'won', legWinner: 0 });
  });
});

test('removed darts are listed per player', () => {
  const { session, removed } = fix(play(start(), `${TO_40}S20 S1 S2/S3 S4 S5/S6`), 4, 1, 'D10');
  expect(removed).toEqual([{ player: 0, fields: ['S2', 'S6'] }, { player: 1, fields: ['S3', 'S4', 'S5'] }]);
  expect(written(session.match)).toMatch(/S20 D10$/);
});

test('undo is only offered when there is a dart', () => {
  expect(view(start()).canUndo).toBe(false);
  expect(view(play(start(), 'S20')).canUndo).toBe(true);
});

test('checkout for the darts left', () => {
  expect(view(play(start(), TO_40)).checkout).toBeNull(); // Bo's pause
  expect(view(goOn(play(start(), TO_40))).checkout).toEqual(['D20']);
});
