// The backup file: export, checking, merge and replace all.

import { createMatch, isField, legRules, playMatch, trimLeg, type Dart, type Match, type Visit } from '../game/index.ts';
import { db, type MatchStatus, type Player, type SavedMatch } from './db.ts';
import { closed, now, setLastBackup } from './repo.ts';

const APP = 'darts';
const FORMAT = 1;

export interface Backup {
  app: typeof APP;
  format: number;
  exportedAt: string;
  /** Removed players and deleted matches too, so a merge can pass that on. */
  players: Player[];
  matches: SavedMatch[];
}

// ---------------------------------------------------------------- export

export async function makeBackup(): Promise<Backup> {
  return db.transaction('r', db.players, db.matches, async () => ({
    app: APP,
    format: FORMAT,
    exportedAt: now(),
    players: await db.players.toArray(),
    matches: await db.matches.toArray(),
  }));
}

export function backupFileName(date = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `darts-${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}.backup.json`;
}

/** The share menu on a phone, a normal download elsewhere. */
export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const backup = await makeBackup();
  const file = new File([JSON.stringify(backup)], backupFileName(), { type: 'application/json' });
  let result: 'shared' | 'downloaded' = 'downloaded';
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      result = 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Sharing doesn't work here after all: download instead.
    }
  }
  if (result === 'downloaded') {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }
  await setLastBackup(backup.exportedAt);
  return result;
}

// ---------------------------------------------------------------- checking a file

/** The message is for the screen. */
export class BackupError extends Error {}

const damaged = (what: string) => new BackupError(`The file is damaged: ${what}. Nothing was changed.`);

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Times are compared as text, so only the format the app writes will do. */
const isTime = (v: unknown): v is string =>
  typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v) && !Number.isNaN(Date.parse(v));

function checkRecord(raw: unknown, what: string): Loose & { id: string; createdAt: string; updatedAt: string; deleted: boolean } {
  if (!isObject(raw) || typeof raw.id !== 'string' || !raw.id || !isTime(raw.createdAt) || !isTime(raw.updatedAt) || typeof raw.deleted !== 'boolean') {
    throw damaged(`a ${what} is incomplete`);
  }
  const { id, createdAt, updatedAt, deleted } = raw as { id: string; createdAt: string; updatedAt: string; deleted: boolean };
  return { ...raw, id, createdAt, updatedAt, deleted };
}

function checkPlayer(raw: unknown): Player {
  const { id, createdAt, updatedAt, deleted, name } = checkRecord(raw, 'player');
  if (typeof name !== 'string' || !name.trim()) throw damaged('a player has no name');
  return { id, createdAt, updatedAt, deleted, name };
}

function checkDart(raw: unknown): Dart {
  if (!isObject(raw) || !isField(raw.field)) throw damaged('a dart has no valid field');
  if (raw.pos === undefined) return { field: raw.field };
  const { pos } = raw;
  if (!isObject(pos) || !Number.isFinite(pos.x) || !Number.isFinite(pos.y)) throw damaged('a dart has no valid position');
  return { field: raw.field, pos: { x: pos.x as number, y: pos.y as number } };
}

function checkVisits(raw: unknown): Visit[] {
  if (!Array.isArray(raw)) throw damaged('a leg has no darts');
  return raw.map((visit: unknown) => {
    if (!isObject(visit) || !Array.isArray(visit.darts) || visit.darts.length < 1 || visit.darts.length > 3) {
      throw damaged('a visit has the wrong number of darts');
    }
    const darts = visit.darts.map(checkDart);
    return visit.skipped === true ? { darts, skipped: true } : { darts };
  });
}

/** Checks the settings and plays every dart again, so a bad match can't break the app later. */
function checkGame(raw: unknown): Match {
  if (!isObject(raw) || !isObject(raw.settings) || !Array.isArray(raw.legs) || raw.legs.length < 1) {
    throw damaged('a match is incomplete');
  }
  const { start, out, legsToWin, players } = raw.settings;
  if ((start !== 501 && start !== 301) || (out !== 'single' && out !== 'double') || typeof legsToWin !== 'number' ||
    !Array.isArray(players) || !players.every((p) => typeof p === 'string')) {
    throw damaged('a match has invalid settings');
  }
  let settings: Match['settings'];
  try {
    ({ settings } = createMatch({ start, out, legsToWin, players }));
  } catch {
    throw damaged('a match has invalid settings');
  }
  const legs = raw.legs.map((leg: unknown) => {
    if (!isObject(leg)) throw damaged('a match is incomplete');
    const visits = checkVisits(leg.visits);
    if (leg.beforeFill === undefined) return { visits };
    if (!Array.isArray(leg.beforeFill)) throw damaged('a match is incomplete');
    return { visits, beforeFill: leg.beforeFill.map(checkVisits) };
  });
  const match = { settings, legs };
  const result = playMatch(match);
  const extraDarts = legs.some((leg, i) => trimLeg(leg, legRules(settings, i)).removed.length > 0);
  const openLeg = result.legs.slice(0, -1).some((leg) => leg.winner === null);
  // The match must not go on after someone has won it.
  const wonEarlier = legs.length > 1 && playMatch({ settings, legs: legs.slice(0, -1) }).winner !== null;
  if (extraDarts || openLeg || wonEarlier) throw damaged("a match doesn't add up");
  return match;
}

function checkMatch(raw: unknown): SavedMatch {
  const { id, createdAt, updatedAt, deleted, status, endedAt, ghost, match: game } = checkRecord(raw, 'match');
  if (status !== 'active' && status !== 'finished' && status !== 'abandoned') throw damaged('a match has no status');
  const match = checkGame(game);
  if (ghost !== undefined && typeof ghost !== 'boolean') throw damaged('a match has invalid settings');
  const base = { id, createdAt, updatedAt, deleted, status: status as MatchStatus, match, ...(ghost !== undefined && { ghost }) };
  if (status === 'active') return base;
  if (!isTime(endedAt)) throw damaged('a match has no end time');
  if ((status === 'finished') !== (playMatch(match).winner !== null)) throw damaged("a match doesn't add up");
  return { ...base, endedAt };
}

const isUnique = (list: { id: string }[]) => new Set(list.map((r) => r.id)).size === list.length;

/** Read a backup file. Throws a BackupError if anything in it is wrong. */
export function readBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError("The file can't be read. Is it a Darts backup?");
  }
  if (!isObject(raw) || raw.app !== APP) throw new BackupError('This is not a Darts backup.');
  if (typeof raw.format !== 'number' || !Number.isInteger(raw.format) || raw.format < 1) throw damaged('it has no version');
  if (raw.format > FORMAT) throw new BackupError('The file comes from a newer version of the app. Update the app first.');
  if (!isTime(raw.exportedAt) || !Array.isArray(raw.players) || !Array.isArray(raw.matches)) {
    throw damaged('part of it is missing');
  }
  const players = raw.players.map(checkPlayer);
  const matches = raw.matches.map(checkMatch);
  if (!isUnique(players) || !isUnique(matches)) throw damaged('something is in it twice');
  const known = new Set(players.map((p) => p.id));
  if (matches.some((m) => m.match.settings.players.some((id) => !known.has(id)))) {
    throw damaged('a match has an unknown player');
  }
  return { app: APP, format: FORMAT, exportedAt: raw.exportedAt, players, matches };
}

// ---------------------------------------------------------------- import

export interface Counts {
  /** Not on this phone yet. */
  added: number;
  /** Newer in the file. */
  updated: number;
  /** Deleted in the file, still here. */
  deleted: number;
  /** The same, or newer here. */
  kept: number;
}

export interface MergePreview {
  players: Counts;
  matches: Counts;
  /** An unfinished match in the file becomes abandoned, because one is being played here. */
  closes: boolean;
}

function compare<T extends Player | SavedMatch>(incoming: T[], here: (T | undefined)[]): { counts: Counts; writes: T[] } {
  const counts: Counts = { added: 0, updated: 0, deleted: 0, kept: 0 };
  const writes: T[] = [];
  incoming.forEach((record, i) => {
    const local = here[i];
    if (local && local.updatedAt >= record.updatedAt) {
      counts.kept++;
      return;
    }
    writes.push(record);
    // Something deleted that was never visible here changes nothing on screen.
    if (record.deleted) counts[local && !local.deleted ? 'deleted' : 'kept']++;
    else counts[local && !local.deleted ? 'updated' : 'added']++;
  });
  return { counts, writes };
}

/** What a merge would write. The active match on this phone stays the active one. */
async function planMerge(backup: Backup) {
  const players = compare(backup.players, await db.players.bulkGet(backup.players.map((p) => p.id)));
  const matches = compare(backup.matches, await db.matches.bulkGet(backup.matches.map((m) => m.id)));
  const here = (await db.matches.where('status').equals('active').toArray()).find((m) => !m.deleted);
  // Unless the file knows that match has ended since.
  const ended = matches.writes.some((m) => m.id === here?.id && (m.status !== 'active' || m.deleted));
  const { list, closes } = keepOneActive(matches.writes, ended ? undefined : here?.id);
  return { players, matches: { ...matches, writes: list }, closes };
}

/**
 * Close all active matches but one: `keep`, or else the newest. The time of
 * change stays the same, so the original still wins once it is played on.
 */
function keepOneActive(matches: SavedMatch[], keep?: string): { list: SavedMatch[]; closes: boolean } {
  const isActive = (m: SavedMatch) => m.status === 'active' && !m.deleted;
  const newest = matches.filter(isActive).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const id = keep ?? newest?.id;
  let closes = false;
  const list = matches.map((m) => {
    if (!isActive(m) || m.id === id) return m;
    closes = true;
    return closed(m);
  });
  return { list, closes };
}

/** What a merge would do. Changes nothing. */
export async function previewMerge(backup: Backup): Promise<MergePreview> {
  return db.transaction('r', db.players, db.matches, async () => {
    const { players, matches, closes } = await planMerge(backup);
    return { players: players.counts, matches: matches.counts, closes };
  });
}

/** Keep everything here and add what is new or newer in the file. */
export async function mergeBackup(backup: Backup): Promise<void> {
  await db.transaction('rw', db.players, db.matches, async () => {
    const { players, matches } = await planMerge(backup);
    await db.players.bulkPut(players.writes);
    await db.matches.bulkPut(matches.writes);
  });
}

/** Make this phone the same as the file. All or nothing. */
export async function replaceAll(backup: Backup): Promise<void> {
  await db.transaction('rw', db.players, db.matches, async () => {
    await db.players.clear();
    await db.matches.clear();
    await db.players.bulkAdd(backup.players);
    await db.matches.bulkAdd(keepOneActive(backup.matches).list);
  });
}

/** What someone would see after a replace. */
export const contents = (data: { players: Player[]; matches: SavedMatch[] }) => ({
  players: data.players.filter((p) => !p.deleted).length,
  matches: data.matches.filter((m) => !m.deleted).length,
});
