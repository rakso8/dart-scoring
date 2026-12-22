import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test } from 'vitest';
import { dartAt } from '../board/board.ts';
import { correctDart, playMatch, skipRest, throwDart, type Dart, type Match, type MatchSettings } from '../game/index.ts';
import { play } from '../game/testing.ts';
import { BackupError, contents, makeBackup, mergeBackup, previewMerge, readBackup, replaceAll } from './backup.ts';
import { db, type SavedMatch } from './db.ts';
import {
  addPlayer, backupDue, closeMatch, deleteMatch, now, removePlayer, renamePlayer, saveMatch, setLastBackup, startMatch, StaleMatchError,
} from './repo.ts';

const wipe = async () => {
  await db.delete();
  await db.open();
};
beforeEach(wipe);

const settings = (players: string[], over: Partial<MatchSettings> = {}): MatchSettings =>
  ({ start: 301, out: 'double', legsToWin: 1, players, ...over });

/** Change the active match and save it, as the match screen does. */
async function change(saved: SavedMatch, edit: (match: Match) => Match): Promise<SavedMatch> {
  const next = { ...saved, match: edit(saved.match), updatedAt: now() };
  await saveMatch(next, saved);
  return next;
}
const WIN = 'T20 T20 T20/MISS MISS MISS/T20 S20 S1/MISS MISS MISS/D20';
const get = async (id: string) => (await db.matches.get(id))!;

async function twoPlayers() {
  const [ann, bo] = [await addPlayer('Ann'), await addPlayer('Bo')];
  return [ann.id, bo.id] as const;
}

describe('players', () => {
  test('add, rename and remove', async () => {
    const player = await addPlayer('  Ann   B ');
    expect(player.name).toBe('Ann B');
    await renamePlayer(player.id, 'ann b'); // only the case
    await removePlayer(player.id);
    expect(await db.players.get(player.id)).toMatchObject({ name: 'ann b', deleted: true });
  });

  test('names are needed, short and used once', async () => {
    await addPlayer('Ann');
    const bo = await addPlayer('Bo');
    await expect(addPlayer('  ')).rejects.toThrow('Enter a name');
    await expect(addPlayer('ANN')).rejects.toThrow('already exists');
    await expect(renamePlayer(bo.id, 'ann')).rejects.toThrow('already exists');
    await expect(addPlayer('A'.repeat(13))).rejects.toThrow('At most 12');
  });

  test('adding a removed player brings the same one back', async () => {
    const ann = await addPlayer('Ann');
    await removePlayer(ann.id);
    expect(await addPlayer('ann')).toMatchObject({ id: ann.id, deleted: false });
    expect(await db.players.count()).toBe(1);
  });
});

describe('matches', () => {
  test('every dart is saved, with its position', async () => {
    let saved = await startMatch(settings([...(await twoPlayers())]));
    const thrown: Dart[] = [dartAt({ x: 1.23, y: -103 })!, dartAt({ x: 200, y: 3 })!, { field: 'S5' }];
    for (const [i, dart] of thrown.entries()) {
      saved = await change(saved, (m) => throwDart(m, dart).match);
      db.close();
      await db.open();
      expect((await get(saved.id)).match.legs[0]!.visits[0]!.darts).toEqual(thrown.slice(0, i + 1));
    }
  });

  test('one active match: starting another abandons it', async () => {
    const players = await twoPlayers();
    const first = await change(await startMatch(settings([...players])), (m) => play(m, 'S20'));
    const second = await startMatch(settings([...players]));
    expect(await get(first.id)).toMatchObject({ status: 'abandoned', deleted: false, endedAt: first.updatedAt });
    expect(await get(second.id)).toMatchObject({ status: 'active' });
  });

  test('finished when won, without the undo history', async () => {
    const saved = await change(await startMatch(settings([...(await twoPlayers())])), (m) => {
      // Bo's visit loses two darts and is filled again, then Ann wins.
      const bust = play(m, 'T20 T20 T20/T20 T20 T20/T20 S20 S1/T20 S20 S1/T20/S20');
      return play(skipRest(correctDart(bust, 4, 0, { field: 'S4' }).match), 'S1 S1/D18');
    });
    await closeMatch();
    const stored = await get(saved.id);
    expect(stored.status).toBe('finished');
    expect(stored.match.legs.some((leg) => 'beforeFill' in leg)).toBe(false);
    expect(playMatch(stored.match)).toEqual(playMatch(saved.match));
  });

  test('a match without darts leaves nothing behind', async () => {
    const saved = await startMatch(settings([...(await twoPlayers())]));
    await closeMatch();
    expect(await get(saved.id)).toMatchObject({ deleted: true });
  });

  test('the ghost is off unless asked for, and stays as it was left', async () => {
    const ann = await addPlayer('Ann');
    expect(await get((await startMatch(settings([ann.id]))).id)).not.toHaveProperty('ghost');
    const saved = await startMatch(settings([ann.id]), { ghost: true });
    const off = { ...saved, ghost: false, updatedAt: now() };
    expect(await get(saved.id)).toMatchObject({ ghost: true });
    await saveMatch(off, saved);
    db.close();
    await db.open();
    expect(await get(saved.id)).toEqual(off);
    await change(off, (m) => play(m, 'S20'));
    expect(await get(saved.id)).toMatchObject({ ghost: false });
    // The next match starts without it again.
    expect(await startMatch(settings([ann.id]))).not.toHaveProperty('ghost');
  });

  test('an old version or a closed match is never saved over', async () => {
    const saved = await startMatch(settings([...(await twoPlayers())]));
    const next = await change(saved, (m) => play(m, 'S20'));
    await expect(change(saved, (m) => play(m, 'S1'))).rejects.toThrow(StaleMatchError);
    await closeMatch();
    await expect(change(next, (m) => play(m, 'S1'))).rejects.toThrow(StaleMatchError);
    expect((await get(saved.id)).match).toEqual(next.match);
  });
});

/** Four matches: won, abandoned, deleted, and one being played with a visit to fill. */
async function fill() {
  const [ann, bo] = await twoPlayers();
  const cy = await addPlayer('Cy');
  const won = await change(await startMatch(settings([ann, bo], { legsToWin: 2 })), (m) => play(m, `${WIN}/MISS MISS MISS/${WIN}`));
  const given = await change(await startMatch(settings([ann])), (m) => {
    let match = m;
    for (let i = 0; i < 40; i++) match = throwDart(match, dartAt({ x: -40 + i * 2.7, y: 180 - i * 1.3 })!).match;
    return match;
  });
  const gone = await change(await startMatch(settings([bo, cy.id])), (m) => play(m, 'S1'));
  const active = await change(await startMatch(settings([ann, bo])), (m) => {
    const bust = play(m, 'T20 T20 T20/T20 T20 T20/T20 S20 S1/T20 S20 S1/T20/S20');
    return throwDart(correctDart(bust, 4, 0, { field: 'S4' }).match, { field: 'S1' }).match;
  });
  await deleteMatch(gone.id);
  await removePlayer(cy.id);
  return { ann, bo, cy: cy.id, won, given, gone, active };
}
const everything = async () => ({
  players: await db.players.orderBy('id').toArray(),
  matches: await db.matches.orderBy('id').toArray(),
});
const file = async () => JSON.stringify(await makeBackup());
const darts = (list: SavedMatch[]) => list.flatMap((m) => m.match.legs.flatMap((l) => l.visits.flatMap((v) => v.darts)));

describe('backup', () => {
  test('export and import on an empty phone keeps every dart', async () => {
    await fill();
    const before = await everything();
    expect(darts(before.matches).filter((d) => d.pos).length).toBeGreaterThan(30);
    const text = await file();
    for (const load of [replaceAll, mergeBackup]) {
      await wipe();
      await load(readBackup(text));
      expect(await everything()).toEqual(before);
    }
  });

  test('the ghost goes along both ways, and files from before it still import', async () => {
    const ann = await addPlayer('Ann');
    for (const ghost of [true, false, undefined]) {
      const saved = await change(await startMatch(settings([ann.id]), { ghost: true }), (m) => play(m, 'S20'));
      const { ghost: _, ...old } = await get(saved.id);
      await db.matches.put(ghost === undefined ? old : { ...old, ghost });
      const before = await everything();
      const text = await file();
      expect(text.includes('ghost')).toBe(ghost !== undefined);
      for (const load of [replaceAll, mergeBackup]) {
        await wipe();
        await load(readBackup(text));
        expect(await everything()).toEqual(before);
      }
      await wipe();
      await db.players.put(ann);
    }
  });

  test('replace all removes what is not in the file', async () => {
    const { ann } = await fill();
    const text = await file();
    const before = await everything();
    await addPlayer('Di');
    await renamePlayer(ann, 'Anna');
    await closeMatch();
    await replaceAll(readBackup(text));
    expect(await everything()).toEqual(before);
    expect(contents(await makeBackup())).toEqual({ players: 2, matches: 3 });
  });

  test('merge keeps the newest of each, after a preview that changes nothing', async () => {
    const { ann, bo, given, active } = await fill();
    const old = await file();
    await renamePlayer(ann, 'Anna');
    await deleteMatch(given.id);
    await change(active, (m) => play(m, 'S1'));
    const here = await everything();

    // An older file changes nothing.
    expect(await previewMerge(readBackup(old))).toEqual({
      players: { added: 0, updated: 0, deleted: 0, kept: 3 }, matches: { added: 0, updated: 0, deleted: 0, kept: 4 }, closes: false,
    });
    await mergeBackup(readBackup(old));
    expect(await everything()).toEqual(here);

    // The newer one brings the changes to the older phone.
    const newer = await file();
    await replaceAll(readBackup(old));
    const di = await addPlayer('Di');
    const before = await everything();
    expect(await previewMerge(readBackup(newer))).toEqual({
      players: { added: 0, updated: 1, deleted: 0, kept: 2 }, matches: { added: 0, updated: 1, deleted: 1, kept: 2 }, closes: false,
    });
    expect(await everything()).toEqual(before);
    await mergeBackup(readBackup(newer));
    const after = await everything();
    expect(after.matches).toEqual(here.matches);
    expect(after.players.map((p) => p.name).sort()).toEqual(['Anna', 'Bo', 'Cy', 'Di']);
    expect(after.players.filter((p) => !p.deleted).map((p) => p.id).sort()).toEqual([ann, bo, di.id].sort());
  });

  test('merge never leaves two active matches, and the original can still win later', async () => {
    const { active } = await fill();
    const other = await file();
    await wipe();
    const mine = await change(await startMatch(settings([(await addPlayer('Di')).id])), (m) => play(m, 'S20'));
    expect((await previewMerge(readBackup(other))).closes).toBe(true);
    await mergeBackup(readBackup(other));
    expect((await db.matches.where('status').equals('active').toArray()).map((m) => m.id)).toEqual([mine.id]);
    expect(await get(active.id)).toMatchObject({ status: 'abandoned', updatedAt: active.updatedAt });
    expect(darts([await get(active.id)])).toEqual(darts([active]));
    readBackup(await file()); // still a valid backup

    // The other phone finishes it and sends a new file.
    const later: SavedMatch = { ...active, updatedAt: now(), match: play(active.match, 'D1 D10') };
    const played = JSON.stringify({ ...JSON.parse(other), matches: [later] });
    await mergeBackup(readBackup(played));
    expect(darts([await get(active.id)])).toEqual(darts([later]));
  });
});

describe('a bad file is refused', () => {
  type Any = any; // eslint-disable-line
  const broken: [string, (b: Any) => void, string][] = [
    ['another app', (b) => (b.app = 'umbriago'), 'not a Darts backup'],
    ['a newer format', (b) => (b.format = 2), 'newer version'],
    ['no format', (b) => delete b.format, 'damaged'],
    ['no players', (b) => delete b.players, 'part of it is missing'],
    ['no matches', (b) => (b.matches = {}), 'part of it is missing'],
    ['a player without a name', (b) => (b.players[0].name = ' '), 'no name'],
    ['a player twice', (b) => b.players.push(b.players[0]), 'twice'],
    ['a player missing', (b) => b.players.splice(0, b.players.length), 'unknown player'],
    ['a match without id', (b) => delete b.matches[0].id, 'incomplete'],
    ['a strange time', (b) => (b.matches[0].updatedAt = 'yesterday'), 'incomplete'],
    ['an unknown status', (b) => (b.matches[0].status = 'paused'), 'status'],
    ['a ghost that is neither on nor off', (b) => (b.matches[0].ghost = 'yes'), 'settings'],
    ['a wrong start score', (b) => (b.matches[0].match.settings.start = 701), 'settings'],
    ['the same player twice in a match', (b) => (b.matches[0].match.settings.players = [b.players[0].id, b.players[0].id]), 'settings'],
    ['no legs', (b) => (b.matches[0].match.legs = []), 'incomplete'],
    ['a dart on field 21', (b) => (b.matches[0].match.legs[0].visits[0].darts[0].field = 'S21'), 'valid field'],
    ['a position that is not a number', (b) => (b.matches[0].match.legs[0].visits[0].darts[0].pos = { x: null, y: 1 }), 'valid position'],
    ['four darts in a visit', (b) => b.matches[0].match.legs[0].visits[0].darts.push({ field: 'S1' }, { field: 'S1' }), 'number of darts'],
    ['an empty visit', (b) => (b.matches[0].match.legs[0].visits[0].darts = []), 'number of darts'],
    ['a finished match nobody won', (b) => Object.assign(b.matches[0], { status: 'finished', endedAt: b.exportedAt }), 'add up'],
    ['a match with a leg nobody won', (b) => b.matches[0].match.legs.push({ visits: [{ darts: [{ field: 'S1' }] }] }), 'add up'],
  ];

  test.each(broken)('%s', async (_, damage, message) => {
    const [ann, bo] = await twoPlayers();
    await change(await startMatch(settings([ann, bo], { legsToWin: 2 })), (m) => play(m, 'S20 S5'));
    const good = await makeBackup();
    readBackup(JSON.stringify(good));
    const bad = structuredClone(good);
    damage(bad);
    const read = () => readBackup(JSON.stringify(bad));
    expect(read).toThrow(BackupError);
    expect(read).toThrow(message);
  });

  test('darts after a win, and legs after the match', async () => {
    const [ann, bo] = await twoPlayers();
    await change(await startMatch(settings([ann, bo])), (m) => play(m, WIN));
    for (const extra of [
      (b: Any) => b.matches[0].match.legs[0].visits.push({ darts: [{ field: 'S1' }] }),
      (b: Any) => b.matches[0].match.legs.push(b.matches[0].match.legs[0]),
    ]) {
      const bad = await makeBackup();
      extra(bad);
      expect(() => readBackup(JSON.stringify(bad))).toThrow('add up');
    }
  });

  test('text that is not JSON', () => {
    for (const text of ['', 'hello', '{"app":"darts"', '[]', 'null']) expect(() => readBackup(text)).toThrow(BackupError);
  });
});

test('the backup reminder', async () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const [ann] = await twoPlayers();
  expect(await backupDue()).toBe(false); // nothing played yet
  await change(await startMatch(settings([ann])), (m) => play(m, 'S20'));
  expect(await backupDue()).toBe(false); // still being played
  await closeMatch();
  expect(await backupDue()).toBe(true);
  await setLastBackup(daysAgo(13));
  expect(await backupDue()).toBe(false);
  await setLastBackup(daysAgo(15));
  expect(await backupDue()).toBe(true);
  await setLastBackup(now());
  expect(await backupDue()).toBe(false);
});
