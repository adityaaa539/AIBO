import { TRACK_RULES_VERSION } from '@/domain/config';
import type { Sport } from '@/domain/sports';
import { computeTrack } from '@/domain/track';
import type { HiddenPlace } from '@/domain/hideEnds';
import type { GeoPoint, Segment } from '@/domain/types';
import type { StepReading } from '@/steps/types';

import { inTransaction, migrate } from './migrations';
import type { BackupState, SqlDatabase, SqlValue, Walk, WalkRepository, WalkStatus } from './types';

interface WalkRow {
  id: number;
  name: string | null;
  notes: string | null;
  sport: Sport;
  status: WalkStatus;
  started_at: number;
  ended_at: number | null;
  steps: number | null;
  steps_sources: string | null;
  steps_read_at: number | null;
  share_id: string | null;
  distance_m: number | null;
  distance_rules_version: number | null;
}
interface SegmentRow {
  id: number;
  started_at: number;
  ended_at: number | null;
}

/** The activity changed, so it is in no backup until the next one. */
const CHANGED = "unsaved_since = coalesce(unsaved_since, CAST(strftime('%s', 'now') AS INTEGER) * 1000)";

/** SQLite limits how many values one statement may carry. */
const POINTS_PER_INSERT = 100;

export async function openWalkRepository(db: SqlDatabase): Promise<WalkRepository> {
  // secure_delete overwrites deleted locations instead of only unlinking them.
  await db.execAsync(
    'PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON;',
  );
  await migrate(db);

  // Transactions share one connection, so writes take turns.
  let lastWrite: Promise<unknown> = Promise.resolve();
  const write = <T>(work: () => Promise<T>): Promise<T> => {
    const result = lastWrite.then(() => inTransaction(db, work));
    lastWrite = result.catch(() => undefined);
    return result;
  };

  const segmentRows = (walkId: number) =>
    db.getAllAsync<SegmentRow>(
      'SELECT id, started_at, ended_at FROM segments WHERE walk_id = ? ORDER BY started_at, id',
      [walkId],
    );

  const readSegments = async (walkId: number): Promise<Segment[]> => {
    const segments: Segment[] = [];
    for (const row of await segmentRows(walkId)) {
      segments.push({
        startedAt: row.started_at,
        endedAt: row.ended_at,
        points: await db.getAllAsync<GeoPoint>(
          `SELECT time, latitude, longitude, accuracy, altitude, altitude_accuracy AS altitudeAccuracy, speed
           FROM points WHERE segment_id = ? ORDER BY time`,
          [row.id],
        ),
      });
    }
    return segments;
  };

  const toWalk = async (row: WalkRow): Promise<Walk> => ({
    id: row.id,
    name: row.name,
    notes: row.notes,
    sport: row.sport,
    status: row.status,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    steps:
      row.steps === null || row.steps_read_at === null
        ? null
        : {
            count: row.steps,
            sources: JSON.parse(row.steps_sources ?? '[]') as string[],
            readAt: row.steps_read_at,
          },
    shareId: row.share_id,
    segments: await readSegments(row.id),
  });

  /** Without this, deleted locations could stay behind in the write-ahead log. */
  const emptyLog = () => db.getAllAsync('PRAGMA wal_checkpoint(TRUNCATE)', []);

  const openSegment = (walkId: number, at: number) =>
    db.runAsync('INSERT INTO segments (walk_id, started_at) VALUES (?, ?)', [walkId, at]);
  const insertPoints = async (rows: SqlValue[][]) => {
    for (let i = 0; i < rows.length; i += POINTS_PER_INSERT) {
      const batch = rows.slice(i, i + POINTS_PER_INSERT);
      await db.runAsync(
        `INSERT OR IGNORE INTO points
           (segment_id, time, latitude, longitude, accuracy, altitude, altitude_accuracy, speed)
         VALUES ${batch.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(', ')}`,
        batch.flat(),
      );
    }
  };
  const toPointRow = (segmentId: number, point: GeoPoint): SqlValue[] => [
    segmentId,
    point.time,
    point.latitude,
    point.longitude,
    point.accuracy,
    point.altitude,
    point.altitudeAccuracy,
    point.speed,
  ];
  const insertHiddenPlaces = async (places: HiddenPlace[]) => {
    for (const { place, center } of places) {
      await db.runAsync(
        `INSERT INTO hidden_places (latitude, longitude, center_latitude, center_longitude)
         VALUES (?, ?, ?, ?)`,
        [place.latitude, place.longitude, center.latitude, center.longitude],
      );
    }
  };
  const readHiddenPlaces = async (): Promise<HiddenPlace[]> => {
    const rows = await db.getAllAsync<{
      latitude: number;
      longitude: number;
      center_latitude: number;
      center_longitude: number;
    }>('SELECT * FROM hidden_places ORDER BY id', []);
    return rows.map((row) => ({
      place: { latitude: row.latitude, longitude: row.longitude },
      center: { latitude: row.center_latitude, longitude: row.center_longitude },
    }));
  };
  const closeSegment = (walkId: number, at: number) =>
    db.runAsync(
      'UPDATE segments SET ended_at = max(started_at, ?) WHERE walk_id = ? AND ended_at IS NULL',
      [at, walkId],
    );

  return {
    start: (at, sport) =>
      write(async () => {
        const { lastInsertRowId } = await db.runAsync(
          "INSERT INTO walks (status, started_at, sport) VALUES ('recording', ?, ?)",
          [at, sport],
        );
        await openSegment(lastInsertRowId, at);
        return lastInsertRowId;
      }),

    pause: (walkId, at) =>
      write(async () => {
        await closeSegment(walkId, at);
        await db.runAsync("UPDATE walks SET status = 'paused' WHERE id = ?", [walkId]);
      }),

    resume: (walkId, at) =>
      write(async () => {
        await openSegment(walkId, at);
        await db.runAsync("UPDATE walks SET status = 'recording' WHERE id = ?", [walkId]);
      }),

    finish: (walkId, at) =>
      write(async () => {
        await closeSegment(walkId, at);
        await db.runAsync(
          `UPDATE walks SET status = 'finished',
             ended_at = (SELECT max(ended_at) FROM segments WHERE walk_id = walks.id)
           WHERE id = ?`,
          [walkId],
        );
        await db.runAsync('UPDATE walks SET unsaved_since = ended_at WHERE id = ?', [walkId]);
      }),

    addPoints: (walkId, points) =>
      write(async () => {
        const segments = await segmentRows(walkId);
        const rows: SqlValue[][] = [];
        for (const point of points) {
          const owner = segments.findLast(
            (s) => point.time >= s.started_at && point.time <= (s.ended_at ?? Infinity),
          );
          if (owner) {
            rows.push(toPointRow(owner.id, point));
          }
        }
        await insertPoints(rows);
        // The saved distance no longer matches the points.
        await db.runAsync('UPDATE walks SET distance_m = NULL WHERE id = ?', [walkId]);
      }),

    get: async (walkId) => {
      const row = await db.getFirstAsync<WalkRow>('SELECT * FROM walks WHERE id = ?', [walkId]);
      return row && toWalk(row);
    },

    findUnfinished: async () => {
      const row = await db.getFirstAsync<WalkRow>(
        "SELECT * FROM walks WHERE status <> 'finished'",
        [],
      );
      return row && toWalk(row);
    },

    listFinished: async () => {
      const rows = await db.getAllAsync<WalkRow & { duration_ms: number }>(
        `SELECT walks.*,
           (SELECT coalesce(sum(ended_at - started_at), 0) FROM segments WHERE walk_id = walks.id)
             AS duration_ms
         FROM walks WHERE status = 'finished' ORDER BY started_at DESC, id DESC`,
        [],
      );
      const summaries = [];
      for (const row of rows) {
        let distance = row.distance_m;
        if (distance === null || row.distance_rules_version !== TRACK_RULES_VERSION) {
          distance = computeTrack({ sport: row.sport, segments: await readSegments(row.id) }).distanceMeters;
          const values = [distance, TRACK_RULES_VERSION, row.id];
          await write(() =>
            db.runAsync(
              'UPDATE walks SET distance_m = ?, distance_rules_version = ? WHERE id = ?',
              values,
            ),
          );
        }
        summaries.push({
          id: row.id,
          name: row.name,
          sport: row.sport,
          startedAt: row.started_at,
          durationMs: row.duration_ms,
          distanceMeters: distance,
        });
      }
      return summaries;
    },

    describe: async (walkId, { name, notes }) => {
      await write(() => db.runAsync(`UPDATE walks SET name = ?, notes = ?, ${CHANGED} WHERE id = ?`, [name, notes, walkId]));
    },

    saveSteps: async (walkId, { count, sources, readAt }: StepReading) => {
      await write(() =>
        db.runAsync(
          `UPDATE walks SET steps = ?, steps_sources = ?, steps_read_at = ?, ${CHANGED} WHERE id = ?`,
          [count, JSON.stringify(sources), readAt, walkId],
        ),
      );
    },

    getShareId: (walkId) =>
      write(async () => {
        const row = await db.getFirstAsync<{ share_id: string | null; hex: string }>(
          'SELECT share_id, lower(hex(randomblob(16))) AS hex FROM walks WHERE id = ?',
          [walkId],
        );
        if (!row) throw new Error('This walk no longer exists.');
        if (row.share_id) return row.share_id;
        const id = row.hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
        await db.runAsync(`UPDATE walks SET share_id = ?, ${CHANGED} WHERE id = ?`, [id, walkId]);
        return id;
      }),

    listHiddenPlaces: readHiddenPlaces,

    addHiddenPlaces: (places) => write(() => insertHiddenPlaces(places)),

    restore: ({ activities, hiddenPlaces }) =>
      write(async () => {
        const rows = await db.getAllAsync<{ started_at: number }>('SELECT started_at FROM walks', []);
        const here = new Set(rows.map((row) => row.started_at));
        let [added, known] = [0, 0];
        for (const { name, notes, sport, startedAt, endedAt, steps, shareId, segments } of activities) {
          if (here.has(startedAt)) {
            known++;
            continue;
          }
          here.add(startedAt);
          added++;
          const { lastInsertRowId } = await db.runAsync(
            `INSERT INTO walks (status, name, notes, sport, started_at, ended_at, steps, steps_sources, steps_read_at, share_id)
             VALUES ('finished', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              name,
              notes,
              sport,
              startedAt,
              endedAt,
              steps && steps.count,
              steps && JSON.stringify(steps.sources),
              steps && steps.readAt,
              shareId,
            ],
          );
          for (const segment of segments) {
            const { lastInsertRowId: segmentId } = await db.runAsync(
              'INSERT INTO segments (walk_id, started_at, ended_at) VALUES (?, ?, ?)',
              [lastInsertRowId, segment.startedAt, segment.endedAt],
            );
            await insertPoints(segment.points.map((point) => toPointRow(segmentId, point)));
          }
        }
        // The old circles must come back. New ones next to them would help others to find the place.
        const keys = new Set((await readHiddenPlaces()).map((place) => JSON.stringify(place)));
        await insertHiddenPlaces(hiddenPlaces.filter((place) => !keys.has(JSON.stringify(place))));
        return { added, known };
      }),

    markBackedUp: (walkIds) =>
      write(async () => {
        for (const id of walkIds) await db.runAsync('UPDATE walks SET unsaved_since = NULL WHERE id = ?', [id]);
      }),

    getBackupState: async () => {
      const state = await db.getFirstAsync<BackupState>(
        `SELECT count(*) AS total, count(unsaved_since) AS missing, min(unsaved_since) AS since
         FROM walks WHERE status = 'finished'`,
        [],
      );
      return state ?? { total: 0, missing: 0, since: null };
    },

    delete: async (walkId) => {
      await write(() => db.runAsync('DELETE FROM walks WHERE id = ?', [walkId]));
      await emptyLog();
    },

    deleteAll: async () => {
      await write(async () => {
        await db.runAsync('DELETE FROM walks', []);
        await db.runAsync('DELETE FROM hidden_places', []);
      });
      await emptyLog();
    },
  };
}
