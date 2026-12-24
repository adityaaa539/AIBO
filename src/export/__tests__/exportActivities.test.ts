import { at } from '@/domain/__tests__/helpers';
import { openTestDatabase } from '@/storage/__tests__/testDatabase';
import { openWalkRepository } from '@/storage/sqliteWalkRepository';

import { exportActivities } from '../exportActivities';
import type { FileSharer } from '../types';

const NOW = new Date(2026, 11, 24, 12).getTime();

async function setup() {
  const repository = await openWalkRepository(openTestDatabase());
  const save = async (start: number, sport: 'walk' | 'ride') => {
    const id = await repository.start(start, sport);
    await repository.addPoints(id, [{ ...at(0, 0), time: start + 1000 }]);
    await repository.finish(id, start + 5000);
    return id;
  };
  const files: { name: string; text: string }[] = [];
  const sharer: FileSharer = {
    async share(name, write) {
      let text = '';
      await write(async (part) => void (text += part));
      files.push({ name, text });
    },
    clear: async () => {},
  };
  return { repository, save, files, sharer };
}

test('one activity is named after its sport and day', async () => {
  const { repository, save, files, sharer } = await setup();
  await save(NOW - 9_000_000, 'walk');
  const id = await save(NOW, 'ride');
  expect(await exportActivities({ repository, sharer }, id)).toBe(1);
  expect(files.map(({ name }) => name)).toEqual(['aibo-ride-2026-12-24.gpx']);
  expect(files[0].text.match(/<trk>/g)).toHaveLength(1);
});

test('everything goes into one file, the oldest first, without what is still being recorded', async () => {
  const { repository, save, files, sharer } = await setup();
  await save(NOW, 'ride');
  await save(NOW - 9_000_000, 'walk');
  await repository.start(NOW + 60_000, 'hike');
  expect(await exportActivities({ repository, sharer }, 'all', NOW)).toBe(2);
  expect(files[0].name).toBe('aibo-all-2026-12-24.gpx');
  expect(files[0].text.match(/<type>\w+/g)).toEqual(['<type>walking', '<type>cycling']);
  expect(files[0].text.trim()).toMatch(/<\/gpx>$/);
});

test('makes no file when there is nothing to export', async () => {
  const { repository, files, sharer } = await setup();
  expect(await exportActivities({ repository, sharer }, 'all')).toBe(0);
  expect(await exportActivities({ repository, sharer }, 7)).toBe(0);
  expect(files).toEqual([]);
});
