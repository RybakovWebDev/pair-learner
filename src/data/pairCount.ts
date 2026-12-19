// How many word pairs a library had when it was last shown, for drawing the right page at once on the next visit while the
// words are still loading (2026-12-19: Learn showed a board and Start that then went, and the Word Editor placeholder rows,
// for a library with too few pairs or none). Kept apart for this browser's library and the account's.
import { PAIR_COUNT_KEY as KEY } from "@/data/localMode";
import { readPersisted, writePersisted } from "@/hooks/usePersistentState";

export type LibraryKind = "local" | "cloud";

/** The library a page is about to show: as `useLibrary` says once it knows, until then as the first-paint script found
 * (`data-local` on <html>). Browser only. */
export const libraryKindNow = (mode: LibraryKind | null): LibraryKind =>
  mode ?? (document.documentElement.hasAttribute("data-local") ? "local" : "cloud");

/** The number of pairs at the last visit, or undefined if there wasn't one. Browser only. */
export const pairsLastTime = (kind: LibraryKind): number | undefined => readPersisted<Partial<Record<LibraryKind, number>>>(KEY, {})[kind];

/** Remembers it, and keeps the first-paint script's mark (`data-no-pairs`, for the library on this page) up to date for a
 * page opened from here without a reload. */
export function rememberPairCount(kind: LibraryKind, count: number) {
  const counts = readPersisted<Partial<Record<LibraryKind, number>>>(KEY, {});
  if (counts[kind] !== count) writePersisted(KEY, { ...counts, [kind]: count });
  document.documentElement.toggleAttribute("data-no-pairs", count === 0);
}
