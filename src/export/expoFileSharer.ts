import { Directory, File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

import type { FileSharer } from './types';

/** About 1,000 hours of recording. */
const MAX_BYTES = 150_000_000;

/** Only this app can read it. The app that was chosen gets access to the one file. */
const exportFolder = () => new Directory(Paths.cache, 'export');

export const expoFileSharer: FileSharer = {
  async share({ name, mimeType, title }, write) {
    await expoFileSharer.clear();
    exportFolder().create();
    const file = new File(exportFolder(), name);
    file.create();
    await write((part) => file.write(part, { append: true }));
    await shareAsync(file.uri, { mimeType, dialogTitle: title });
    // The file stays for now, because the other app may still be reading it.
  },

  async open() {
    // No type is given, because apps like Google Drive forget which type the file had.
    const picked = await File.pickFileAsync();
    if (picked.canceled) return null;
    // A video chosen by mistake would not fit into memory. No backup starts like this text.
    return picked.result.size > MAX_BYTES ? '' : picked.result.text();
  },

  async clear() {
    const folder = exportFolder();
    if (folder.exists) folder.delete();
  },
};
