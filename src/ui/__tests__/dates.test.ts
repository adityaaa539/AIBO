import { nameByTime } from '../dates';

test.each([
  [5, 'walk', 'Morning walk'],
  [12, 'run', 'Afternoon run'],
  [17, 'ride', 'Evening ride'],
  [22, 'hike', 'Night hike'],
] as const)('names an activity at %d:00', (hour, sport, name) => {
  expect(nameByTime(new Date(2026, 11, 23, hour).getTime(), sport)).toBe(name);
});
