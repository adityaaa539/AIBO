/** Hands a file to another app that the person chooses. */
export interface FileSharer {
  /** `write` may add the text in parts, so that a large file never has to fit into memory. */
  share(name: string, write: (add: (part: string) => Promise<void>) => Promise<void>): Promise<void>;
  /** Deletes the copies this app keeps of earlier files. */
  clear(): Promise<void>;
}
