import { localDate } from '@/domain/calendar';
import type { FileSharer } from '@/export/types';
import type { BackupState, WalkRepository } from '@/storage/types';

import { createBackupWriter, readBackup } from './backupFile';

const REMIND_AFTER_MS = 14 * 24 * 3_600_000;

/** Offers a file with everything. Returns the activities in it. Call `markBackedUp` once the person has kept the file. */
export async function saveBackup(
  { repository, files }: { repository: WalkRepository; files: Pick<FileSharer, 'share'> },
  now = Date.now(),
): Promise<number[]> {
  const ids = (await repository.listFinished()).map(({ id }) => id).reverse();
  if (ids.length === 0) return [];
  const saved: number[] = [];
  const file = { name: `aibo-backup-${localDate(now)}.aibo`, mimeType: 'application/octet-stream', title: 'Save backup' };
  await files.share(file, async (add) => {
    const writer = createBackupWriter(add);
    await writer.start();
    for (const id of ids) {
      const activity = await repository.get(id);
      if (!activity || activity.endedAt === null) continue;
      await writer.addActivity({ ...activity, endedAt: activity.endedAt });
      saved.push(id);
    }
    await writer.finish(await repository.listHiddenPlaces());
  });
  return saved;
}

/** Adds what is missing here. Throws a BackupError, and changes nothing, if the file cannot be used. */
export const restoreBackup = async (repository: WalkRepository, text: string) => repository.restore(readBackup(text));

export const isBackupDue = ({ since }: BackupState, now: number) => since !== null && now - since >= REMIND_AFTER_MS;
