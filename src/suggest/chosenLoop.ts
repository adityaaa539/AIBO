import type { Suggestion } from './types';

/** The loop the user picked to walk. The Record map shows it. Kept in memory only. */
export interface ChosenLoop {
  get(): Suggestion | null;
  set(loop: Suggestion | null): void;
  subscribe(listener: () => void): () => void;
}

export function createChosenLoop(): ChosenLoop {
  let chosen: Suggestion | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => chosen,
    set: (loop) => {
      chosen = loop;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}
