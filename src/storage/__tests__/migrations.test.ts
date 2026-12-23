import { migrate, type Migration } from '../migrations';
import { openTestDatabase } from './testDatabase';

const version = async (db: ReturnType<typeof openTestDatabase>) =>
  (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version', []))?.user_version;

const first: Migration = 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT)';
const second: Migration = "ALTER TABLE notes ADD COLUMN mood TEXT DEFAULT 'calm'";

test('a new database gets every migration', async () => {
  const db = openTestDatabase();
  await migrate(db, [first, second]);
  expect(await version(db)).toBe(2);
});

test('an existing database keeps its data and gets only the new migration', async () => {
  const db = openTestDatabase();
  await migrate(db, [first]);
  await db.runAsync('INSERT INTO notes (body) VALUES (?)', ['hello']);
  await migrate(db, [first, second]);
  expect(await db.getAllAsync('SELECT body, mood FROM notes', [])).toEqual([
    { body: 'hello', mood: 'calm' },
  ]);
});

test('a failing migration changes nothing', async () => {
  const db = openTestDatabase();
  await expect(migrate(db, [`${first}; THIS IS NOT SQL`])).rejects.toThrow();
  expect(await version(db)).toBe(0);
  expect(await db.getAllAsync("SELECT name FROM sqlite_master WHERE name = 'notes'", [])).toEqual([]);
});

test('refuses a database from a newer app version', async () => {
  const db = openTestDatabase();
  await migrate(db, [first, second]);
  await expect(migrate(db, [first])).rejects.toThrow(/newer version/);
});
