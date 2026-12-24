import { DOMParser } from '@xmldom/xmldom';

import { at } from '@/domain/__tests__/helpers';
import type { GeoPoint } from '@/domain/types';
import type { Walk } from '@/storage/types';

import { GPX_END, GPX_START, gpxTrack } from '../gpx';

const START = Date.UTC(2026, 11, 24, 6, 30);
const point = (seconds: number, more: Partial<GeoPoint> = {}): GeoPoint => {
  const base = at(seconds, seconds * 1.4);
  return { ...base, time: START + base.time, altitude: 216.5, altitudeAccuracy: 3.2, speed: 1.4, ...more };
};
const ride: Walk = {
  id: 1,
  name: null,
  notes: null,
  sport: 'ride',
  status: 'finished',
  startedAt: START,
  endedAt: START + 90_000,
  steps: null,
  shareId: 'must-not-be-in-the-file',
  segments: [
    { startedAt: START, endedAt: START + 30_000, points: [point(3), point(6, { accuracy: 60 })] },
    { startedAt: START + 60_000, endedAt: START + 90_000, points: [point(63, { accuracy: null, altitude: null, altitudeAccuracy: null, speed: null })] },
  ],
};

/** Reads a file the way another program would. */
function read(gpx: string) {
  const root = new DOMParser().parseFromString(gpx, 'text/xml').documentElement!;
  const all = (parent: Element, name: string) => Array.from(parent.getElementsByTagName(name));
  const text = (parent: Element, name: string) => all(parent, name)[0]?.textContent ?? null;
  const number = (parent: Element, name: string) => {
    const value = text(parent, name);
    return value === null ? null : Number(value);
  };
  return all(root, 'trk').map((track) => ({
    name: text(track, 'name'),
    notes: text(track, 'desc'),
    type: text(track, 'type'),
    steps: number(track, 'aibo:steps'),
    segments: all(track, 'trkseg').map((segment) => ({
      startedAt: Date.parse(text(segment, 'aibo:start')!),
      endedAt: Date.parse(text(segment, 'aibo:end')!),
      points: all(segment, 'trkpt').map((p) => ({
        time: Date.parse(text(p, 'time')!),
        latitude: Number(p.getAttribute('lat')),
        longitude: Number(p.getAttribute('lon')),
        accuracy: number(p, 'aibo:accuracy'),
        altitude: number(p, 'ele'),
        altitudeAccuracy: number(p, 'aibo:elevationAccuracy'),
        speed: number(p, 'aibo:speed'),
      })),
    })),
  }));
}

test('can be read back with the same points, times and pauses', () => {
  const [track] = read(GPX_START + gpxTrack(ride) + GPX_END);
  expect(track.type).toBe('cycling');
  expect(track.steps).toBeNull();
  const near = (p: GeoPoint) => ({
    ...p,
    latitude: expect.closeTo(p.latitude, 7),
    longitude: expect.closeTo(p.longitude, 7),
  });
  expect(track.segments).toEqual(ride.segments.map((s) => ({ ...s, points: s.points.map(near) })));
});

test('holds several activities, with steps', () => {
  const walk: Walk = { ...ride, sport: 'walk', steps: { count: 130, sources: ['android'], readAt: 1 } };
  const tracks = read(GPX_START + gpxTrack(ride) + gpxTrack(walk) + GPX_END);
  expect(tracks.map(({ type, steps }) => [type, steps])).toEqual([['cycling', null], ['walking', 130]]);
});

test('writes small numbers without an exponent, which GPX does not allow', () => {
  const zero = { ...ride, segments: [{ ...ride.segments[0], points: [point(3, { latitude: 1e-7, longitude: -2e-7 })] }] };
  expect(gpxTrack(zero)).toContain('<trkpt lat="0.00000010" lon="-0.00000020">');
});

test('does not contain the id on the server', () => {
  expect(gpxTrack(ride)).not.toContain('must-not-be');
});

test('has the name and notes as they were typed', () => {
  const name = 'Tom & "Ann" <3';
  const notes = 'First line\nSecond ]]> line \u0007\u{1F6B6}';
  const [track] = read(GPX_START + gpxTrack({ ...ride, name, notes }) + GPX_END);
  // A control character is not allowed in XML and is left out.
  expect(track).toMatchObject({ name, notes: 'First line\nSecond ]]> line \u{1F6B6}' });
  expect(read(GPX_START + gpxTrack(ride) + GPX_END)[0]).toMatchObject({ name: expect.stringMatching(/ ride$/), notes: null });
});
