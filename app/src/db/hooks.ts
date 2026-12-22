// Reads that redraw the screen when the data changes. Undefined while loading.

import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Player, type SavedMatch } from './db.ts';
import { backupDue, getLastBackup } from './repo.ts';

/** Players that aren't removed, by name. */
export const usePlayers = (): Player[] | undefined =>
  useLiveQuery(async () =>
    (await db.players.toArray()).filter((p) => !p.deleted).sort((a, b) => a.name.localeCompare(b.name)),
  );

/** Null when there is none, or it was removed. */
export const usePlayer = (id: string): Player | null | undefined =>
  useLiveQuery(async () => {
    const player = await db.players.get(id);
    return player && !player.deleted ? player : null;
  }, [id]);

/** Names by id, removed players too, for matches they played. */
export const useNames = (): ((id: string) => string) | undefined =>
  useLiveQuery(async () => {
    const names = new Map((await db.players.toArray()).map((p) => [p.id, p.name]));
    return (id: string) => names.get(id) ?? 'Unknown';
  });

const newestFirst = (a: SavedMatch, b: SavedMatch) => b.createdAt.localeCompare(a.createdAt);

/** Null when there is none. */
export const useActiveMatch = (): SavedMatch | null | undefined =>
  useLiveQuery(async () => {
    const active = await db.matches.where('status').equals('active').toArray();
    return active.filter((m) => !m.deleted).sort(newestFirst)[0] ?? null;
  });

/** Finished and abandoned matches, newest first. */
export const usePastMatches = (): SavedMatch[] | undefined =>
  useLiveQuery(async () =>
    (await db.matches.where('status').notEqual('active').toArray()).filter((m) => !m.deleted).sort(newestFirst),
  );

export const usePastMatch = (id: string): SavedMatch | null | undefined =>
  useLiveQuery(async () => {
    const saved = await db.matches.get(id);
    return saved && !saved.deleted && saved.status !== 'active' ? saved : null;
  }, [id]);

/** The settings of the newest match, to start from next time. */
export const useLastSettings = () =>
  useLiveQuery(async () => (await db.matches.toArray()).sort(newestFirst)[0]?.match.settings ?? null);

export const useLastBackup = (): string | null | undefined => useLiveQuery(getLastBackup);
export const useBackupDue = (): boolean | undefined => useLiveQuery(backupDue);
