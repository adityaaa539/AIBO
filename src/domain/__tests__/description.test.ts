import { NAME_LIMIT, NOTES_LIMIT, tidyDescription, titleOf } from '../description';

const morning = new Date(2026, 11, 24, 7).getTime();

test('an activity without a name is called after the time of day', () => {
  expect(titleOf({ name: null, startedAt: morning, sport: 'run' })).toBe('Morning run');
  expect(titleOf({ name: 'Around the lake', startedAt: morning, sport: 'run' })).toBe('Around the lake');
});

test('a name is one line, notes keep their lines', () => {
  expect(tidyDescription('  Around \n the   lake ', ' One.\n\nTwo. \n')).toEqual({ name: 'Around the lake', notes: 'One.\n\nTwo.' });
  expect(tidyDescription('   ', '\n ')).toEqual({ name: null, notes: null });
});

test('too long texts are cut, without breaking an emoji', () => {
  const { name, notes } = tidyDescription('🚶'.repeat(NAME_LIMIT + 5), 'a'.repeat(NOTES_LIMIT + 5));
  expect([...name!]).toHaveLength(NAME_LIMIT);
  expect(name).toBe('🚶'.repeat(NAME_LIMIT));
  expect(notes).toHaveLength(NOTES_LIMIT);
});
