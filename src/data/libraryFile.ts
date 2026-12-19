// A whole library in one Excel file, to keep a backup or move words between this browser, an account and the apps. The
// format is the same on the web, iOS and Android: see the iOS repo's docs/library-file-format.md.
//
// - Sheet "Pairs": a header row (Word 1, Word 2, Tag 1, Tag 2, ...), then one row per pair, newest first, with each of its
//   tags in a cell of its own (so a tag name can hold any character, commas and quotes too).
// - Sheet "Tags": a header row (Tag), then every tag, oldest first, also those no pair has.
// - Sheet "Pair Learner": Format = "Pair Learner library", Version = 1, Exported (ISO time), Word pairs, Tags. This is how
//   a library file is told apart from a simple two-column list.
//
// Every cell is text, so "007", "=SUM(A1)" or "TRUE" stay as they were typed. Restoring keeps the words exactly: no
// capitalising, cutting at commas or trimming, unlike importing a list.
import type { Pair, Tag } from "@/constants";
import { newId, pairKey } from "@/data/ids";
import type { Library } from "@/data/library";
import { localError, MAX_LOCAL_PAIRS, MAX_LOCAL_TAGS } from "@/data/localLibrary";
import { creationTimes } from "@/utils/fileUtils";

export const FORMAT_NAME = "Pair Learner library";
export const FORMAT_VERSION = 1;
const PAIRS_SHEET = "Pairs";
const TAGS_SHEET = "Tags";
const INFO_SHEET = "Pair Learner";
const MAX_WORD_LENGTH = 35;
const BATCH = 1000;

export interface LibraryContents {
  /** Newest first, as the library lists them. */
  pairs: { word1: string; word2: string; tags: string[] }[];
  /** Every tag name, oldest first. */
  tags: string[];
}

/** Puts the whole library into a workbook (an .xlsx file's bytes). */
export async function writeLibraryFile(contents: LibraryContents, exportedAt = new Date()) {
  const XLSX = await import("xlsx");
  const tagColumns = Math.max(1, ...contents.pairs.map((pair) => pair.tags.length));
  const text = (value: string) => ({ t: "s" as const, v: value, z: "@" });
  const sheet = (rows: string[][]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows.map((row) => row.map(text)));
    return ws;
  };
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    book,
    sheet([
      ["Word 1", "Word 2", ...Array.from({ length: tagColumns }, (_, i) => `Tag ${i + 1}`)],
      ...contents.pairs.map((pair) => [pair.word1, pair.word2, ...pair.tags]),
    ]),
    PAIRS_SHEET,
  );
  XLSX.utils.book_append_sheet(book, sheet([["Tag"], ...contents.tags.map((name) => [name])]), TAGS_SHEET);
  XLSX.utils.book_append_sheet(
    book,
    sheet([
      ["Format", FORMAT_NAME],
      ["Version", String(FORMAT_VERSION)],
      ["Exported", exportedAt.toISOString()],
      ["Word pairs", String(contents.pairs.length)],
      ["Tags", String(contents.tags.length)],
    ]),
    INFO_SHEET,
  );
  return XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

/** The library as the file holds it: names in place of tag ids. */
export function toContents(pairs: Pair[], tags: Tag[]): LibraryContents {
  const byOldest = [...tags].sort((a, b) => ((a.created_at ?? "") < (b.created_at ?? "") ? -1 : 1));
  const nameOf = new Map(tags.map((tag) => [tag.id, tag.name]));
  return {
    pairs: pairs.map((pair) => ({
      word1: pair.word1,
      word2: pair.word2,
      tags: [...new Set(pair.tag_ids ?? [])].flatMap((id) => (nameOf.has(id) ? [nameOf.get(id)!] : [])),
    })),
    tags: byOldest.map((tag) => tag.name),
  };
}

export type ReadResult =
  | { kind: "library"; contents: LibraryContents; version: number }
  | { kind: "not-library" }
  | { kind: "newer"; version: number }
  | { kind: "unreadable" };

const cell = (value: unknown) => (value === undefined || value === null ? "" : String(value));

/** Reads a file and says whether it's a library file. Nothing in it is changed. */
export async function readLibraryFile(file: Blob): Promise<ReadResult> {
  const XLSX = await import("xlsx");
  let book;
  try {
    book = XLSX.read(await file.arrayBuffer(), { type: "array", raw: true, cellText: false, cellDates: false });
  } catch {
    return { kind: "unreadable" };
  }
  const rows = (name: string) => {
    const ws = book.Sheets[name];
    return ws ? (XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "", blankrows: false }) as unknown[][]) : null;
  };
  const info = rows(INFO_SHEET);
  const field = (key: string) => cell(info?.find((row) => cell(row[0]) === key)?.[1]);
  if (!info || field("Format") !== FORMAT_NAME) return { kind: "not-library" };
  const version = Number(field("Version")) || 0;
  if (version > FORMAT_VERSION) return { kind: "newer", version };
  const pairRows = rows(PAIRS_SHEET) ?? [];
  const tagRows = rows(TAGS_SHEET) ?? [];
  const pairs = pairRows.slice(1).map((row) => ({
    word1: cell(row[0]),
    word2: cell(row[1]),
    tags: row.slice(2).map(cell).filter((name) => name !== ""),
  }));
  const tags = tagRows.slice(1).map((row) => cell(row[0])).filter((name) => name !== "");
  return { kind: "library", contents: { pairs, tags }, version };
}

/** What importing a library file into a library would do, before anything is changed. */
export interface RestorePlan {
  /** New tag names, in the file's order. */
  newTags: string[];
  /** Pairs to add, newest first, with tag names. */
  newPairs: { word1: string; word2: string; tags: string[] }[];
  /** Pairs there already (both words exactly the same) that get tags they didn't have: pair id → tag names to add. */
  tagChanges: { id: string; tags: string[] }[];
  /** Rows of the file that are a pair the library has already. */
  duplicates: number;
  /** Rows that are the same as an earlier row of the file: an account can hold a pair twice, and its export then does
   * too. Counted apart, as "Already in your library: 5" for a library of two pairs made no sense (2026-12-20). */
  repeated: number;
  /** Rows that can't be pairs: a word missing or longer than 35 characters. */
  invalid: number;
  /** What the library would hold afterwards, and whether that's more than it can. */
  pairsAfter: number;
  tagsAfter: number;
  tooMany: boolean;
}

const isValidWord = (word: string) => word.trim() !== "" && [...word].length <= MAX_WORD_LENGTH;

/** Merging: everything there stays; new pairs and tags are added; a pair there already gets the file's tags as well. */
export function planMerge(contents: LibraryContents, existing: { pairs: Pair[]; tags: Tag[] }): RestorePlan {
  const tagNames = new Set(existing.tags.map((tag) => tag.name));
  const newTags: string[] = [];
  const addTag = (name: string) => {
    if (!tagNames.has(name)) {
      tagNames.add(name);
      newTags.push(name);
    }
  };
  contents.tags.forEach(addTag);
  const nameOf = new Map(existing.tags.map((tag) => [tag.id, tag.name]));
  const existingByKey = new Map(existing.pairs.map((pair) => [pairKey(pair), pair]));
  const fileByKey = new Map<string, { word1: string; word2: string; tags: string[] }>();
  const tagChanges = new Map<string, Set<string>>();
  let duplicates = 0;
  let repeated = 0;
  let invalid = 0;
  for (const row of contents.pairs) {
    if (!isValidWord(row.word1) || !isValidWord(row.word2)) {
      invalid++;
      continue;
    }
    row.tags.forEach(addTag);
    const key = pairKey(row);
    const there = existingByKey.get(key);
    if (there) {
      duplicates++;
      const has = new Set((there.tag_ids ?? []).map((id) => nameOf.get(id)).filter(Boolean) as string[]);
      const missing = row.tags.filter((name) => !has.has(name));
      if (missing.length) {
        const set = tagChanges.get(there.id) ?? new Set<string>();
        missing.forEach((name) => set.add(name));
        tagChanges.set(there.id, set);
      }
      continue;
    }
    const earlier = fileByKey.get(key);
    if (earlier) {
      repeated++;
      earlier.tags = [...new Set([...earlier.tags, ...row.tags])];
      continue;
    }
    fileByKey.set(key, { word1: row.word1, word2: row.word2, tags: [...new Set(row.tags)] });
  }
  const newPairs = [...fileByKey.values()];
  const pairsAfter = existing.pairs.length + newPairs.length;
  const tagsAfter = existing.tags.length + newTags.length;
  return {
    newTags,
    newPairs,
    tagChanges: [...tagChanges].map(([id, names]) => ({ id, tags: [...names] })),
    duplicates,
    repeated,
    invalid,
    pairsAfter,
    tagsAfter,
    tooMany: pairsAfter > MAX_LOCAL_PAIRS || tagsAfter > MAX_LOCAL_TAGS,
  };
}

/** Replacing: the library becomes what the file holds. */
export const planReplace = (contents: LibraryContents) => planMerge(contents, { pairs: [], tags: [] });

/** Whether the library holds nothing the file doesn't: no pair, no tag, no tag on a pair, and no pair twice (a file never
 * holds one twice). With a file that also adds nothing, the two are the same, and replacing would only delete everything
 * and write it back. */
export function holdsNothingElse(existing: { pairs: Pair[]; tags: Tag[] }, contents: LibraryContents) {
  const inFile = planReplace(contents);
  const fileTags = new Set(inFile.newTags);
  if (existing.tags.some((tag) => !fileTags.has(tag.name))) return false;
  const nameOf = new Map(existing.tags.map((tag) => [tag.id, tag.name]));
  const fileByKey = new Map(inFile.newPairs.map((pair) => [pairKey(pair), new Set(pair.tags)]));
  const seen = new Set<string>();
  for (const pair of existing.pairs) {
    const key = pairKey(pair);
    const tagsInFile = fileByKey.get(key);
    if (!tagsInFile || seen.has(key)) return false;
    seen.add(key);
    // An id of a tag that's gone isn't a tag the pair has.
    if ((pair.tag_ids ?? []).some((id) => nameOf.has(id) && !tagsInFile.has(nameOf.get(id)!))) return false;
  }
  return true;
}

/** Reads a whole library, checking that nothing was missed (an account's is read in batches). */
export async function readWholeLibrary(library: Library) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const [pairs, tags, count] = await Promise.all([library.fetchAllPairs(), library.fetchTags(), library.countPairs()]);
    const failed = pairs.error ?? tags.error ?? count.error;
    if (failed) return { error: failed };
    // A change made elsewhere meanwhile: read again.
    if (count.count === null || count.count === pairs.data!.length) return { error: null, pairs: pairs.data!, tags: tags.data! };
  }
  return { error: localError("The library changed while it was read.") };
}

/** Carries out a plan: tags first, then the new pairs in batches, then the tags added to pairs there already.
 * `onProgress` hears how many pairs are saved. A failure stops it: what's saved stays, and importing the same file again
 * adds the rest (everything saved is then a duplicate). */
export async function applyPlan(library: Library, plan: RestorePlan, onProgress?: (saved: number, total: number) => void) {
  const tags = await library.fetchTags();
  if (tags.error) return { error: tags.error, saved: 0 };
  const idOf = new Map(tags.data.map((tag) => [tag.name, tag.id]));
  // A millisecond apart, so that they keep the file's order (oldest first).
  const start = Date.now();
  for (const [i, name] of plan.newTags.entries()) {
    if (idOf.has(name)) continue;
    const id = newId();
    const created_at = new Date(start + i).toISOString();
    const { error } = await library.restoreTag({ id, name, user_id: library.userId, created_at });
    if (error) return { error, saved: 0 };
    idOf.set(name, id);
  }
  const ids = (names: string[]) => names.flatMap((name) => (idOf.has(name) ? [idOf.get(name)!] : []));

  const existing = await library.fetchAllPairs();
  if (existing.error) return { error: existing.error, saved: 0 };
  const times = creationTimes(plan.newPairs.length, existing.data);
  const rows = plan.newPairs.map((pair, i) => ({
    id: newId(),
    word1: pair.word1,
    word2: pair.word2,
    tag_ids: ids(pair.tags),
    user_id: library.userId,
    created_at: times[i],
  }));
  let saved = 0;
  for (let from = 0; from < rows.length; from += BATCH) {
    onProgress?.(saved, rows.length);
    const { error } = await library.insertPairs(rows.slice(from, from + BATCH));
    if (error) return { error, saved };
    saved += Math.min(BATCH, rows.length - from);
  }
  onProgress?.(saved, rows.length);

  const byId = new Map(existing.data.map((pair) => [pair.id, pair]));
  for (const change of plan.tagChanges) {
    const pair = byId.get(change.id);
    if (!pair) continue;
    const { error } = await library.updatePair(pair.id, { tag_ids: [...new Set([...(pair.tag_ids ?? []), ...ids(change.tags)])] });
    if (error) return { error, saved };
  }
  return { error: null, saved };
}

/** Empties a library: the pairs, then the tags (as "Delete all" does). */
export async function emptyLibrary(library: Library) {
  const pairs = await library.deleteAllPairs();
  if (pairs.error) return pairs;
  return library.deleteAllTags();
}
