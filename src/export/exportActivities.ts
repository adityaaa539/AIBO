import { localDate } from '@/domain/calendar';
import type { WalkRepository } from '@/storage/types';

import { GPX_END, GPX_START, gpxTrack } from './gpx';
import type { FileSharer } from './types';

interface Dependencies {
  repository: WalkRepository;
  sharer: Pick<FileSharer, 'share'>;
}

/** Makes one GPX file and lets the person choose where it goes. Returns how many activities are in it. */
export async function exportActivities(
  { repository, sharer }: Dependencies,
  which: number | 'all',
  now = Date.now(),
): Promise<number> {
  const finished = await repository.listFinished();
  const wanted = which === 'all' ? finished.reverse() : finished.filter(({ id }) => id === which);
  if (wanted.length === 0) return 0;

  const [name, day] = which === 'all' ? ['all', now] : [wanted[0].sport, wanted[0].startedAt];
  const file = {
    name: `aibo-${name}-${localDate(day)}.gpx`,
    mimeType: 'application/gpx+xml',
    title: 'Export GPX file',
  };
  await sharer.share(file, async (add) => {
    await add(GPX_START);
    for (const { id } of wanted) {
      const activity = await repository.get(id);
      if (activity) await add(gpxTrack(activity));
    }
    await add(GPX_END);
  });
  return wanted.length;
}
