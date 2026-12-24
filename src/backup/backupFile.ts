import { tidyDescription } from '@/domain/description';
import type { HiddenPlace } from '@/domain/hideEnds';
import { SPORTS, type Sport } from '@/domain/sports';
import type { GeoPoint, Place, Segment } from '@/domain/types';
import type { ActivityCopy } from '@/storage/types';

/**
 * A backup is a text file with one JSON value in each line: a header, one line for each activity,
 * the hidden places, and an end with a checksum. It has only ASCII characters.
 */
const FORMAT = 'aibo-backup';
const VERSION = 1;

export type BackupProblem = 'foreign' | 'damaged' | 'newer';
export class BackupError extends Error {
  constructor(readonly kind: BackupProblem) {
    super(`This backup cannot be restored: ${kind}`);
  }
}

export interface Backup {
  /** Reads each activity when it is needed, so that not all have to fit into memory. */
  activities: Iterable<ActivityCopy>;
  hiddenPlaces: HiddenPlace[];
}

/** Finds damage by accident (FNV-1a). It is no protection against someone who changes the file on purpose. */
export function checksum(text: string, start = 0x811c9dc5): number {
  let hash = start;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

const toLine = (value: unknown) =>
  `${JSON.stringify(value).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)}\n`;

const pointToList = (p: GeoPoint) => [
  p.time,
  p.latitude,
  p.longitude,
  p.accuracy,
  p.altitude,
  p.altitudeAccuracy,
  p.speed,
];

/** Writes a backup in parts. */
export function createBackupWriter(add: (part: string) => Promise<void>) {
  let hash = checksum('');
  let activities = 0;
  const write = async (value: unknown) => {
    const line = toLine(value);
    hash = checksum(line, hash);
    await add(line);
  };
  return {
    start: () => write({ format: FORMAT, version: VERSION }),
    addActivity: async ({ name, notes, sport, startedAt, endedAt, steps, shareId, segments }: ActivityCopy) => {
      activities++;
      const parts = segments.map((s) => ({ startedAt: s.startedAt, endedAt: s.endedAt, points: s.points.map(pointToList) }));
      await write({ name, notes, sport, startedAt, endedAt, steps, shareId, segments: parts });
    },
    finish: async (hiddenPlaces: HiddenPlace[]) => {
      await write({ hiddenPlaces });
      await add(toLine({ activities, checksum: hash }));
    },
  };
}

function check(isRight: boolean): asserts isRight {
  if (!isRight) throw new BackupError('damaged');
}
const asRecord = (value: unknown): Record<string, unknown> => {
  check(typeof value === 'object' && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
const asList = (value: unknown): unknown[] => {
  check(Array.isArray(value));
  return value;
};
const asNumber = (value: unknown, min = -Infinity, max = Infinity): number => {
  check(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max);
  return value;
};
const asText = (value: unknown): string => {
  check(typeof value === 'string');
  return value;
};
const orNull = <T>(value: unknown, read: (value: unknown) => T): T | null => (value === null ? null : read(value));

const parse = (line: string): unknown => {
  try {
    return JSON.parse(line);
  } catch {
    throw new BackupError('damaged');
  }
};

const readPlace = (value: unknown): Place => {
  const { latitude, longitude } = asRecord(value);
  return { latitude: asNumber(latitude, -90, 90), longitude: asNumber(longitude, -180, 180) };
};

function readPoint(value: unknown): GeoPoint {
  const list = asList(value);
  check(list.length === 7);
  const [time, latitude, longitude, accuracy, altitude, altitudeAccuracy, speed] = list;
  const number = (item: unknown) => asNumber(item);
  return {
    time: asNumber(time),
    ...readPlace({ latitude, longitude }),
    accuracy: orNull(accuracy, number),
    altitude: orNull(altitude, number),
    altitudeAccuracy: orNull(altitudeAccuracy, number),
    speed: orNull(speed, number),
  };
}

function readSegment(value: unknown): Segment {
  const segment = asRecord(value);
  const startedAt = asNumber(segment.startedAt);
  const points = asList(segment.points).map(readPoint);
  check(points.every((point, i) => i === 0 || point.time > points[i - 1].time));
  return { startedAt, endedAt: asNumber(segment.endedAt, startedAt), points };
}

function readActivity(line: string): ActivityCopy {
  const activity = asRecord(parse(line));
  const startedAt = asNumber(activity.startedAt);
  const sport = asText(activity.sport) as Sport;
  check(SPORTS.includes(sport));
  const shareId = orNull(activity.shareId, asText);
  check(shareId === null || /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(shareId));
  return {
    ...tidyDescription(orNull(activity.name, asText) ?? '', orNull(activity.notes, asText) ?? ''),
    sport,
    startedAt,
    endedAt: asNumber(activity.endedAt, startedAt),
    steps: orNull(activity.steps, (value) => {
      const { count, sources, readAt } = asRecord(value);
      return { count: asNumber(count, 0), sources: asList(sources).map(asText), readAt: asNumber(readAt) };
    }),
    shareId,
    segments: asList(activity.segments).map(readSegment),
  };
}

/** Checks the whole file before it returns anything. */
export function readBackup(text: string): Backup {
  const headerEnd = text.indexOf('\n');
  let header: Record<string, unknown>;
  try {
    header = asRecord(parse(text.slice(0, Math.max(0, headerEnd))));
  } catch {
    throw new BackupError('foreign');
  }
  if (header.format !== FORMAT) throw new BackupError('foreign');
  if (asNumber(header.version) > VERSION) throw new BackupError('newer');

  check(text.endsWith('\n'));
  const endStart = text.lastIndexOf('\n', text.length - 2) + 1;
  const placesStart = text.lastIndexOf('\n', endStart - 2) + 1;
  check(placesStart > headerEnd);
  const end = asRecord(parse(text.slice(endStart)));
  check(end.checksum === checksum(text.slice(0, endStart)));

  const activities = {
    *[Symbol.iterator]() {
      for (let from = headerEnd + 1; from < placesStart; ) {
        const to = text.indexOf('\n', from);
        yield readActivity(text.slice(from, to));
        from = to + 1;
      }
    },
  };
  check(end.activities === Array.from(activities, () => null).length);
  const { hiddenPlaces } = asRecord(parse(text.slice(placesStart, endStart)));
  return {
    activities,
    hiddenPlaces: asList(hiddenPlaces).map((value) => {
      const { place, center } = asRecord(value);
      return { place: readPlace(place), center: readPlace(center) };
    }),
  };
}
