// The database on the phone (IndexedDB, through Dexie).
//
// RULE: never clear or recreate it once the app is in use. A schema change is a
// new `this.version(n)` step that keeps what is there.

import Dexie, { type Table } from 'dexie';
import type { Match } from '../game/index.ts';

/** Deleting only sets `deleted`, so merging an older backup doesn't bring it back. */
interface Synced {
  id: string;
  createdAt: string;
  /** Merging a backup keeps the newest version. */
  updatedAt: string;
  deleted: boolean;
}

export interface Player extends Synced {
  name: string;
}

export type MatchStatus = 'active' | 'finished' | 'abandoned';

export interface SavedMatch extends Synced {
  /** A match that has been won stays active until its result screen is closed. */
  status: MatchStatus;
  /** When it was last changed before it was closed. Only when the match is over. */
  endedAt?: string;
  /** Solo: the ghost is shown. Missing in matches from before there was one, and when it was never on. */
  ghost?: boolean;
  /** Settings and darts. Scores and statistics are never stored. */
  match: Match;
}

export class DartsDB extends Dexie {
  players!: Table<Player, string>;
  matches!: Table<SavedMatch, string>;
  meta!: Table<{ key: string; value: string }, string>;

  constructor() {
    // 'strict': a dart is on disk before the save counts as done.
    super('darts', { chromeTransactionDurability: 'strict' });
    this.version(1).stores({ players: 'id', matches: 'id, status', meta: 'key' });
  }
}

export const db = new DartsDB();
