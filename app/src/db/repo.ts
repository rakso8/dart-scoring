// Everything the app saves goes through here.

import { createMatch, playMatch, type Match, type MatchSettings } from '../game/index.ts';
import { db, type Player, type SavedMatch } from './db.ts';

export const MAX_NAME = 12;

let lastTime = '';
/** The time now, always later than the previous call, so two edits never tie. */
export function now(): string {
  let time = new Date().toISOString();
  if (time <= lastTime) time = new Date(Date.parse(lastTime) + 1).toISOString();
  return (lastTime = time);
}

/** crypto.randomUUID only exists over https, and testing on a phone at home is http. */
function newId(): string {
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const stamp = () => {
  const time = now();
  return { id: newId(), createdAt: time, updatedAt: time, deleted: false };
};

// ---------------------------------------------------------------- players

/** The message is for the screen. */
export class NameError extends Error {}

const cleanName = (name: string) => name.trim().replace(/\s+/g, ' ');
const sameName = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

async function checkName(raw: string, except?: string): Promise<string> {
  const name = cleanName(raw);
  if (!name) throw new NameError('Enter a name.');
  if (name.length > MAX_NAME) throw new NameError(`At most ${MAX_NAME} characters.`);
  const taken = await db.players.filter((p) => !p.deleted && p.id !== except && sameName(p.name, name)).first();
  if (taken) throw new NameError(`${taken.name} already exists.`);
  return name;
}

/** Adding a removed player's name again brings that player back, matches included. */
export async function addPlayer(raw: string): Promise<Player> {
  return db.transaction('rw', db.players, async () => {
    const name = await checkName(raw);
    const removed = await db.players.filter((p) => p.deleted && sameName(p.name, name)).first();
    const player = removed ? { ...removed, name, deleted: false, updatedAt: now() } : { ...stamp(), name };
    await db.players.put(player);
    return player;
  });
}

export async function renamePlayer(id: string, raw: string): Promise<void> {
  await db.transaction('rw', db.players, async () => {
    await db.players.update(id, { name: await checkName(raw, id), updatedAt: now() });
  });
}

/** Takes the player off the list. Their matches keep the name. */
export async function removePlayer(id: string): Promise<void> {
  await db.players.update(id, { deleted: true, updatedAt: now() });
}

// ---------------------------------------------------------------- matches

/** Without the undo history, which is no use once the match is over. */
const onlyDarts = (match: Match): Match => ({
  settings: match.settings,
  legs: match.legs.map(({ visits }) => ({ visits })),
});

/** What a match becomes when it stops being the active one. */
export function closed(saved: SavedMatch): SavedMatch {
  const { winner } = playMatch(saved.match);
  return {
    ...saved,
    status: winner === null ? 'abandoned' : 'finished',
    endedAt: saved.updatedAt,
    match: onlyDarts(saved.match),
    // Nothing was thrown, so there is nothing to keep.
    deleted: saved.deleted || saved.match.legs[0]!.visits.length === 0,
  };
}

async function closeAllActive(): Promise<void> {
  const active = await db.matches.where('status').equals('active').toArray();
  await db.matches.bulkPut(active.map((saved) => ({ ...closed(saved), updatedAt: now() })));
}

/** Finished if someone has won it, otherwise abandoned. */
export async function closeMatch(): Promise<void> {
  await db.transaction('rw', db.matches, closeAllActive);
}

/** There is one active match: an earlier one is closed. The ghost is off unless asked for. */
export async function startMatch(settings: MatchSettings, { ghost = false } = {}): Promise<SavedMatch> {
  const saved: SavedMatch = { ...stamp(), status: 'active', match: createMatch(settings), ...(ghost && { ghost }) };
  await db.transaction('rw', db.matches, async () => {
    await closeAllActive();
    await db.matches.add(saved);
  });
  return saved;
}

/** Thrown when the match on disk is not the one this screen was showing. */
export class StaleMatchError extends Error {}

/** Save the active match. `previous` is the version it was made from. */
export async function saveMatch(next: SavedMatch, previous: SavedMatch): Promise<void> {
  await db.transaction('rw', db.matches, async () => {
    const stored = await db.matches.get(next.id);
    if (stored?.status !== 'active' || stored.deleted || stored.updatedAt !== previous.updatedAt) {
      throw new StaleMatchError('This match was changed in another window.');
    }
    await db.matches.put(next);
  });
}

export async function deleteMatch(id: string): Promise<void> {
  await db.matches.update(id, { deleted: true, updatedAt: now() });
}

// ---------------------------------------------------------------- backup reminder

const LAST_BACKUP = 'lastBackupAt';

export async function setLastBackup(time: string): Promise<void> {
  await db.meta.put({ key: LAST_BACKUP, value: time });
}

export async function getLastBackup(): Promise<string | null> {
  return (await db.meta.get(LAST_BACKUP))?.value ?? null;
}

export const REMIND_AFTER_DAYS = 14;

export const daysSince = (time: string) => Math.floor((Date.now() - Date.parse(time)) / 86_400_000);

/** True when a played match is in no backup and the last backup is old or missing. */
export async function backupDue(): Promise<boolean> {
  const last = await getLastBackup();
  if (last !== null && daysSince(last) < REMIND_AFTER_DAYS) return false;
  const unsaved = await db.matches
    .filter((m) => !m.deleted && m.status !== 'active' && (last === null || m.updatedAt > last))
    .first();
  return unsaved !== undefined;
}

// ---------------------------------------------------------------- storage

/** Ask the browser not to clear the data when the phone runs low on space. */
export async function keepStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Not supported: nothing to do.
  }
}
