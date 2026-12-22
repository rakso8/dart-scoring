import { describe, expect, test } from 'vitest';
import {
  correctDart, createMatch, playMatch, rematch, skipRest, throwDart, undo,
  type Dart, type Field, type Match, type MatchSettings,
} from './index.ts';
import { play, written } from './testing.ts';

const newMatch = (over: Partial<MatchSettings> = {}): Match =>
  createMatch({ start: 301, out: 'double', legsToWin: 1, players: ['ann', 'bo'], ...over });
const turn = (match: Match) => playMatch(match).current.turn;
const fields = (list: Dart[]) => list.map((d) => d.field);
const correct = (match: Match, visit: number, dart: number, field: Field) =>
  correctDart(match, visit, dart, { field });

// Both players on 40 after two visits each. Ann throws next.
const TO_40 = 'T20 T20 T20/T20 T20 T20/T20 S20 S1/T20 S20 S1/';
// The starter wins at once from 40, the other player never gets a third visit.
const LEG = `${TO_40}D20/`;

describe('settings', () => {
  test('limits', () => {
    expect(() => newMatch({ players: [] })).toThrow();
    expect(() => newMatch({ players: ['a', 'b', 'c', 'd', 'e'] })).toThrow();
    expect(() => newMatch({ players: ['a', 'a'] })).toThrow();
    for (const legsToWin of [0, 11, 1.5]) expect(() => newMatch({ legsToWin })).toThrow();
    expect(() => newMatch({ players: ['a'], legsToWin: 2 })).toThrow();
    newMatch({ players: ['a'] });
    newMatch({ players: ['a', 'b', 'c', 'd'], legsToWin: 10 });
  });

  test('a rematch moves the starter one step', () => {
    const next = rematch(play(newMatch({ players: ['a', 'b', 'c'] }), 'S20'));
    expect(next.settings.players).toEqual(['b', 'c', 'a']);
    expect(next.legs).toEqual([{ visits: [] }]);
    expect(rematch(newMatch({ players: ['a'] })).settings.players).toEqual(['a']);
  });
});

describe('legs', () => {
  test('the starter moves one step every leg and the match ends at X legs', () => {
    let match = newMatch({ legsToWin: 2 });
    match = play(match, LEG);
    expect(playMatch(match)).toMatchObject({ legsWon: [1, 0], winner: null, current: { turn: null } });
    match = play(match, LEG); // Bo starts leg two
    expect(playMatch(match)).toMatchObject({ legsWon: [1, 1], winner: null });
    match = play(match, LEG); // and Ann leg three
    expect(playMatch(match)).toMatchObject({ legsWon: [2, 1], winner: 0 });
    expect(() => throwDart(match, { field: 'S1' })).toThrow();
  });

  test('with three players the starter comes back after three legs', () => {
    let match = newMatch({ players: ['a', 'b', 'c'], legsToWin: 3 });
    const starters: number[] = [];
    const others = 'MISS MISS MISS/MISS MISS MISS/';
    for (let i = 0; i < 4; i++) {
      match = play(match, 'T20');
      starters.push(turn(match)!.player);
      match = play(match, `T20 T20/${others}T20 S20 S1/${others}D20`);
    }
    expect(starters).toEqual([0, 1, 2, 0]);
  });

  test('a change never touches the match it came from', () => {
    const match = play(newMatch(), 'S20 S5');
    const copy = JSON.parse(JSON.stringify(match));
    throwDart(match, { field: 'S1' });
    correct(match, 0, 0, 'T20');
    skipRest(match);
    undo(match);
    expect(match).toEqual(copy);
  });

  test('a dart keeps its position', () => {
    const dart: Dart = { field: 'T20', pos: { x: 1.5, y: -103 } };
    expect(throwDart(newMatch(), dart).match.legs[0]!.visits[0]!.darts).toEqual([dart]);
  });
});

describe('undo', () => {
  test('one dart at a time, back to the start', () => {
    let match = play(newMatch(), 'S20 S20 S20/S5');
    const seen = [];
    for (let i = 0; i < 5; i++) seen.push(written((match = undo(match))));
    expect(seen).toEqual(['S20 S20 S20', 'S20 S20', 'S20', '', '']);
    expect(turn(match)).toMatchObject({ player: 0, dartsLeft: 3, remaining: 301 });
  });

  test('a bust', () => {
    const match = undo(play(newMatch(), `${TO_40}S20 S20`));
    expect(turn(match)).toMatchObject({ player: 0, remaining: 20, dartsLeft: 2 });
  });

  test('a win, also after the next leg has started', () => {
    const match = undo(play(newMatch({ legsToWin: 2 }), `${LEG}S20`));
    expect(match.legs).toHaveLength(1);
    expect(playMatch(match).legsWon).toEqual([1, 0]);
    expect(playMatch(undo(match))).toMatchObject({ legsWon: [0, 0], current: { turn: { player: 0, remaining: 40 } } });
  });

  test('the end of the match', () => {
    const match = undo(play(newMatch(), LEG));
    expect(playMatch(match).winner).toBeNull();
    expect(playMatch(play(match, 'D20')).winner).toBe(0);
  });
});

describe('correcting', () => {
  test('changes the score and leaves later darts with their players', () => {
    const { match, removed } = correct(play(newMatch(), 'S20 S20 S20/S5 S5 S5/S1'), 0, 1, 'T20');
    expect(removed).toEqual([]);
    expect(written(match)).toBe('S20 T20 S20 / S5 S5 S5 / S1');
    expect(playMatch(match).current.remaining).toEqual([200, 286]);
  });

  test('a dart that does not exist is an error', () => {
    const match = play(newMatch(), 'S20');
    expect(() => correct(match, 0, 1, 'S1')).toThrow();
    expect(() => correct(match, 1, 0, 'S1')).toThrow();
  });

  test('a bust appears: the rest of the visit is removed and reported', () => {
    const { match, removed } = correct(play(newMatch(), `${TO_40}S1 S2 S3/S20`), 4, 0, 'T20');
    expect(fields(removed)).toEqual(['S2', 'S3']);
    expect(playMatch(match).current.visits[4]).toMatchObject({ outcome: 'bust', after: 40 });
    expect(turn(match)).toMatchObject({ player: 1, remaining: 20, dartsLeft: 2 });
  });

  test('a bust appears in a later visit', () => {
    // Ann has 161 after her first visit. Corrected to 121, T20 T20 leaves 1, so S1 was never thrown.
    const before = play(newMatch(), 'T20 T20 S20/S1 S1 S1/T20 T20 S1/S1 S1 S1/S10 S10 S5/S7');
    const { match, removed } = correct(before, 0, 2, 'T20');
    expect(fields(removed)).toEqual(['S1']);
    expect(playMatch(match).current.visits[2]).toMatchObject({ before: 121, after: 121, outcome: 'bust' });
    expect(playMatch(match).current.remaining).toEqual([96, 288]);
  });

  test('a bust disappears: the next dart fills the short visit', () => {
    const { match, removed } = correct(play(newMatch(), `${TO_40}T20/S20`), 4, 0, 'S4');
    expect(removed).toEqual([]);
    expect(turn(match)).toEqual({ player: 0, visit: 4, remaining: 36, dartsLeft: 2, filling: true });
    const filled = play(match, 'S4 MISS');
    expect(written(filled)).toMatch(/S4 S4 MISS \/ S20$/);
    expect(turn(filled)).toMatchObject({ player: 1, visit: 5, remaining: 20, dartsLeft: 2, filling: false });
  });

  test('a bust disappears: the missing darts are marked "not thrown"', () => {
    const match = skipRest(correct(play(newMatch(), `${TO_40}T20/S20`), 4, 0, 'S4').match);
    expect(playMatch(match).current.visits[4]).toMatchObject({ after: 36, countedDarts: 3, outcome: 'done' });
    expect(turn(match)).toMatchObject({ player: 1, visit: 5, dartsLeft: 2 });
    expect(turn(undo(play(match, 'S1')))).toMatchObject({ player: 1, visit: 5, dartsLeft: 2 });
  });

  test('a win appears: everything after it is removed and reported', () => {
    const { match, removed } = correct(play(newMatch(), `${TO_40}S20 S1 S2/S3 S4 S5/S6`), 4, 1, 'D10');
    expect(fields(removed)).toEqual(['S2', 'S3', 'S4', 'S5', 'S6']);
    expect(playMatch(match).winner).toBe(0);
    expect(written(match)).toMatch(/S20 D10$/);
  });

  test('a win disappears: the same player throws on', () => {
    const { match } = correct(play(newMatch(), `${TO_40}D20`), 4, 0, 'S20');
    expect(playMatch(match).winner).toBeNull();
    expect(turn(match)).toEqual({ player: 0, visit: 4, remaining: 20, dartsLeft: 2, filling: false });
  });

  test('a win turns into a bust', () => {
    const { match } = correct(play(newMatch(), `${TO_40}S20 D10`), 4, 1, 'S20');
    expect(turn(match)).toMatchObject({ player: 1, visit: 5, remaining: 40 });
  });

  test('a win counts only when no earlier visit lacks darts', () => {
    // Ann's bust goes away after Bo has won.
    const { match } = correct(play(newMatch(), `${TO_40}T20/D20`), 4, 0, 'S4');
    expect(playMatch(match)).toMatchObject({ winner: null, current: { turn: { player: 0, filling: true } } });
    expect(playMatch(skipRest(match)).winner).toBe(1);
    // Ann wins with the missing dart instead: Bo's dart was never thrown.
    const { match: ann, removed } = throwDart(match, { field: 'D18' });
    expect(fields(removed)).toEqual(['D20']);
    expect(playMatch(ann).winner).toBe(0);
  });

  test('a finished leg until the next one starts, then only the new leg', () => {
    const finished = play(newMatch({ legsToWin: 2 }), LEG);
    expect(playMatch(correct(finished, 4, 0, 'S20').match).legsWon).toEqual([0, 0]);
    const started = play(finished, 'S20');
    expect(() => correct(started, 4, 0, 'S20')).toThrow();
    const { match } = correct(started, 0, 0, 'S5');
    expect(match.legs[0]).toBe(started.legs[0]);
    expect(playMatch(match).current.remaining).toEqual([301, 296]);
  });
});

describe('undo after a correction', () => {
  // Ann's bust became S4, so her visit lacks two darts. Bo has thrown S20 since.
  const short = correct(play(newMatch(), `${TO_40}T20/S20`), 4, 0, 'S4').match;

  test('takes back the dart just filled in, not the other player\'s', () => {
    const one = play(short, 'S1');
    const two = play(one, 'S2');
    expect(written(undo(two))).toBe(written(one));
    expect(written(undo(undo(two)))).toBe(written(short));
    expect(written(undo(undo(undo(two))))).toMatch(/S4$/);
  });

  test('takes back "not thrown"', () => {
    expect(turn(undo(skipRest(short)))).toEqual(turn(short));
    expect(turn(undo(skipRest(play(short, 'S1'))))).toMatchObject({ player: 0, dartsLeft: 1 });
  });

  test('brings back darts the filled-in dart removed', () => {
    const { match, removed } = throwDart(short, { field: 'D18' });
    expect(fields(removed)).toEqual(['S20']);
    expect(written(undo(match))).toBe(written(short));
  });

  test('goes back to throwing order once someone has thrown again', () => {
    const match = play(short, 'S1 S2/S3');
    expect(written(undo(match))).toMatch(/S4 S1 S2 \/ S20$/);
    expect(written(undo(undo(match)))).toMatch(/S4 S1 S2$/);
  });

  test('always changes something when "not thrown" was followed by a bust', () => {
    const skipped = skipRest(play(newMatch(), `${TO_40}S20`));
    const bust = correct(skipped, 4, 0, 'T20').match;
    expect(turn(bust)).toMatchObject({ player: 1 });
    expect(turn(undo(bust))).toMatchObject({ player: 0, remaining: 40, dartsLeft: 3 });
  });
});

test('"not thrown" needs a visit that has started', () => {
  expect(() => skipRest(newMatch())).toThrow();
  expect(() => skipRest(play(newMatch(), LEG))).toThrow();
});
