import type { SqlDatabase } from './types';

export type Migration = string;

/**
 * Applied in order, once each. Never edit a migration that has been released:
 * add a new one at the end.
 */
export const MIGRATIONS: Migration[] = [
  `
  CREATE TABLE walks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    status TEXT NOT NULL CHECK (status IN ('recording', 'paused', 'finished')),
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    steps INTEGER,
    steps_sources TEXT,
    steps_read_at INTEGER,
    distance_m REAL,
    distance_rules_version INTEGER
  );
  CREATE UNIQUE INDEX only_one_unfinished_walk ON walks ((1)) WHERE status <> 'finished';

  CREATE TABLE segments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    walk_id INTEGER NOT NULL REFERENCES walks (id) ON DELETE CASCADE,
    started_at INTEGER NOT NULL,
    ended_at INTEGER
  );
  CREATE INDEX segments_by_walk ON segments (walk_id, started_at);

  CREATE TABLE points (
    segment_id INTEGER NOT NULL REFERENCES segments (id) ON DELETE CASCADE,
    time INTEGER NOT NULL,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    accuracy REAL,
    PRIMARY KEY (segment_id, time)
  ) WITHOUT ROWID;
  `,
  `
  ALTER TABLE walks ADD COLUMN share_id TEXT;

  CREATE TABLE hidden_places (
    id INTEGER PRIMARY KEY,
    latitude REAL NOT NULL,
    longitude REAL NOT NULL,
    center_latitude REAL NOT NULL,
    center_longitude REAL NOT NULL
  );
  `,
  // Not shown yet. Recorded so that elevation and speed can be worked out for these walks later.
  `
  ALTER TABLE points ADD COLUMN altitude REAL;
  ALTER TABLE points ADD COLUMN altitude_accuracy REAL;
  ALTER TABLE points ADD COLUMN speed REAL;
  `,
  // Until now there were only walks.
  `
  ALTER TABLE walks ADD COLUMN sport TEXT NOT NULL DEFAULT 'walk'
    CHECK (sport IN ('walk', 'run', 'ride', 'hike'));

  -- When the phone did not know a value, it was saved as 0.
  UPDATE walks SET distance_m = NULL WHERE id IN (
    SELECT walk_id FROM segments JOIN points ON segment_id = segments.id WHERE accuracy = 0
  );
  UPDATE points SET accuracy = nullif(accuracy, 0), altitude = nullif(altitude, 0),
    altitude_accuracy = nullif(altitude_accuracy, 0)
  WHERE accuracy = 0 OR altitude = 0 OR altitude_accuracy = 0;
  `,
  `
  ALTER TABLE walks ADD COLUMN name TEXT;
  ALTER TABLE walks ADD COLUMN notes TEXT;

  -- When something first changed that is in no backup yet. Empty once everything is in one.
  ALTER TABLE walks ADD COLUMN unsaved_since INTEGER;
  UPDATE walks SET unsaved_since = coalesce(ended_at, started_at);
  `,
];

export async function inTransaction<T>(db: SqlDatabase, work: () => Promise<T>): Promise<T> {
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    const result = await work();
    await db.execAsync('COMMIT');
    return result;
  } catch (error) {
    await db.execAsync('ROLLBACK');
    throw error;
  }
}

export async function migrate(db: SqlDatabase, migrations = MIGRATIONS): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []);
  const current = row?.user_version ?? 0;
  if (current > migrations.length) {
    throw new Error('These walks were saved by a newer version of the app. Please update it.');
  }
  for (let index = current; index < migrations.length; index++) {
    await inTransaction(db, async () => {
      await db.execAsync(migrations[index]);
      await db.execAsync(`PRAGMA user_version = ${index + 1}`);
    });
  }
}
