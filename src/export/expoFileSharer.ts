import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import type { FileSharer } from './types';

/** Only this app can read it. The app that was chosen gets access to the one file. */
const exportFolder = () => new Directory(Paths.cache, 'export');

export const expoFileSharer: FileSharer = {
  async share(name, write) {
    await expoFileSharer.clear();
    exportFolder().create();
    const file = new File(exportFolder(), name);
    file.create();
    await write((part) => file.write(part, { append: true }));
    await shareAsync(file.uri, { mimeType: 'application/gpx+xml', dialogTitle: 'Export GPX file' });
    // The file stays for now, because the other app may still be reading it.
  },

  async clear() {
    const folder = exportFolder();
    if (folder.exists) folder.delete();
  },
};
