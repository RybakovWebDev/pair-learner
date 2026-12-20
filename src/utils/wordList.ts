import type { Pair } from "@/constants";

/** Pairs for a board that aren't in any library. */
export const asPairs = (words: { word1: string; word2: string }[]): Pair[] =>
  words.map((pair, i) => ({ ...pair, id: String(i), user_id: "list", tag_ids: [] }));

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** A list's pairs as importing it makes them: every word gets a capital. */
export const importedPairs = (entries: { first: string; second: string }[]) =>
  asPairs(entries.map((entry) => ({ word1: capital(entry.first), word2: capital(entry.second) })));
