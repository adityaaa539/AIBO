import { activeDurationMs, describePace, formatClimb, formatDistance, formatDuration, formatPace, paceSecondsPerKm } from '../metrics';

describe('active time', () => {
  test('leaves out pauses', () => {
    const segments = [
      { startedAt: 0, endedAt: 60_000, points: [] },
      { startedAt: 100_000, endedAt: 130_000, points: [] },
    ];
    expect(activeDurationMs(segments, 999_000)).toBe(90_000);
  });

  test('counts an open segment up to now', () => {
    expect(activeDurationMs([{ startedAt: 10_000, endedAt: null, points: [] }], 25_000)).toBe(15_000);
  });

  test('is never negative when the clock is changed', () => {
    expect(activeDurationMs([{ startedAt: 10_000, endedAt: null, points: [] }], 5_000)).toBe(0);
  });
});

describe('pace', () => {
  test('is seconds per kilometre', () => {
    expect(paceSecondsPerKm(2000, 1_200_000)).toBe(600);
  });

  test('is unknown below 50 m, where it would be noise', () => {
    expect(paceSecondsPerKm(49, 60_000)).toBeNull();
  });
});

describe('what a sport shows', () => {
  test('pace on foot, speed on a bicycle', () => {
    expect(describePace('run', 300)).toEqual({ label: 'Pace', value: '5:00 /km' });
    expect(describePace('ride', 144)).toEqual({ label: 'Speed', value: '25.0 km/h' });
  });
  test('a dash when it is unknown', () => {
    expect(describePace('ride', null)).toEqual({ label: 'Speed', value: '–' });
  });
});

describe('formatting', () => {
  test.each([[0, '0.00 km'], [1234, '1.23 km'], [12_345, '12.35 km']])('distance %d', (m, text) => {
    expect(formatDistance(m)).toBe(text);
  });
  test.each([[0, '0:00'], [65_900, '1:05'], [3_725_000, '1:02:05']])('duration %d', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });
  test.each([[0, '0 m'], [97, '100 m'], [null, '–']])('climb %s, rounded to 10 m', (meters, text) => {
    expect(formatClimb(meters)).toBe(text);
  });
  test.each([[600, '10:00 /km'], [359.7, '6:00 /km'], [null, '–']])('pace %s', (pace, text) => {
    expect(formatPace(pace)).toBe(text);
  });
});
