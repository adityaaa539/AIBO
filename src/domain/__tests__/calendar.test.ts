import { localDate, weekStart } from '../calendar';

test('the date on the phone, also shortly after midnight', () => {
  expect(localDate(new Date(2026, 0, 5, 0, 1).getTime())).toBe('2026-01-05');
  expect(localDate(new Date(2026, 11, 23, 23, 59).getTime())).toBe('2026-12-23');
});

test.each([
  ['Monday', new Date(2026, 11, 21, 0, 0), new Date(2026, 11, 21)],
  ['Wednesday', new Date(2026, 11, 23, 15, 30), new Date(2026, 11, 21)],
  ['Sunday', new Date(2026, 11, 27, 23, 59), new Date(2026, 11, 21)],
  ['across a new year', new Date(2027, 0, 2), new Date(2026, 11, 28)],
])('the week starts on Monday: %s', (_, now, expected) => {
  expect(weekStart(now.getTime())).toBe(expected.getTime());
});
