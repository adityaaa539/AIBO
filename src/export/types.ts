export interface SharedFile {
  name: string;
  mimeType: string;
  /** Above the list of apps to choose from. */
  title: string;
}

/** Hands a file to another app that the person chooses. */
export interface FileSharer {
  /** `write` may add the text in parts, so that a large file never has to fit into memory. */
  share(file: SharedFile, write: (add: (part: string) => Promise<void>) => Promise<void>): Promise<void>;
  /** Lets the person choose a file and returns its text, or null if they chose none. */
  open(): Promise<string | null>;
  /** Deletes the copies this app keeps of earlier files. */
  clear(): Promise<void>;
}
