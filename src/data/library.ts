// Where a library is kept: in the account (Supabase) or in this browser only (IndexedDB, `localLibrary.ts`). The pages
// and the Word Editor's store use a `Library` and don't know which; both answer in the same shapes (`{ data, error }`,
// Supabase's error codes for "full", "there already" and so on), so the same rules and messages work for both. The app
// has the same split: `PairsData`, with `LocalPairsData` and `SyncedPairsData`.
import type { PostgrestError } from "@supabase/supabase-js";

import type { Pair, Tag } from "@/constants";
import * as pairs from "@/data/pairs";
import * as tags from "@/data/tags";

/** Data when there's no error, as Supabase's own answers say. */
export type Answer<Data> = { data: Data; error: null } | { data: null; error: PostgrestError };
type Result<Data> = PromiseLike<Answer<Data>>;
type Done = PromiseLike<{ error: PostgrestError | null }>;

export interface Library {
  kind: "cloud" | "local";
  /** The account's id, or "local" for this browser's library. */
  userId: string;
  countPairs(): PromiseLike<{ count: number | null; error: PostgrestError | null }>;
  fetchPairsPage(from: number, to: number): Result<Pair[]>;
  fetchPairsAfter(after: pairs.PageCursor, limit: number): Result<Pair[]>;
  fetchAllPairs(): Result<Pair[]>;
  searchPairs(query: string, tagIds: string[], isWanted?: () => boolean): Result<Pair[]>;
  insertPair(pair: Pair): Result<Pair[]>;
  insertPairs(newPairs: (Omit<Pair, "id"> & { id?: string })[]): Result<Pair[]>;
  fetchTagsOfPair(id: string): Result<Pick<Pair, "id" | "tag_ids">[]>;
  updatePair(id: string, fields: Partial<Omit<Pair, "id">>): Done;
  deletePair(id: string): Result<Pair[]>;
  deletePairs(ids: string[]): PromiseLike<{ error: PostgrestError | null; deletedIds: string[]; rows: Pair[] }>;
  deleteAllPairs(): Done;
  removeTagFromAllPairs(tagId: string): PromiseLike<{ ids: string[]; error: PostgrestError | null }>;
  addTagToPairs(ids: string[], tagId: string): PromiseLike<PostgrestError | null>;
  countTagUse(): Result<Record<string, number>>;
  clearTagsFromAllPairs(): Done;
  fetchTags(): Result<Tag[]>;
  fetchTagsNewestFirst(): Result<Tag[]>;
  findTagIdsByName(query: string): Result<Pick<Tag, "id">[]>;
  insertTag(id: string, name: string): Result<Tag[]>;
  renameTag(id: string, name: string): Done;
  deleteAllTags(): Done;
  deleteTag(id: string): Result<Tag[]>;
  restoreTag(row: Tag): Result<Tag[]>;
}

/** The account's library: exactly the queries the site has always made. */
export function cloudLibrary(userId: string): Library {
  return {
    kind: "cloud",
    userId,
    countPairs: () => pairs.countPairs(userId),
    fetchPairsPage: (from, to) => pairs.fetchPairsPage(userId, from, to),
    fetchPairsAfter: (after, limit) => pairs.fetchPairsAfter(userId, after, limit),
    fetchAllPairs: () => pairs.fetchAllPairs(userId),
    searchPairs: (query, tagIds, isWanted) => pairs.searchPairs(userId, query, tagIds, isWanted),
    insertPair: (pair) => pairs.insertPair(pair),
    insertPairs: (newPairs) => pairs.insertPairs(newPairs),
    fetchTagsOfPair: (id) => pairs.fetchTagsOfPair(id),
    updatePair: (id, fields) => pairs.updatePair(id, fields),
    deletePair: (id) => pairs.deletePair(id),
    deletePairs: (ids) => pairs.deletePairs(ids),
    deleteAllPairs: () => pairs.deleteAllPairs(userId),
    removeTagFromAllPairs: (tagId) => pairs.removeTagFromAllPairs(userId, tagId),
    addTagToPairs: (ids, tagId) => pairs.addTagToPairs(ids, tagId),
    countTagUse: () => pairs.countTagUse(userId),
    clearTagsFromAllPairs: () => pairs.clearTagsFromAllPairs(userId),
    fetchTags: () => tags.fetchTags(userId),
    fetchTagsNewestFirst: () => tags.fetchTagsNewestFirst(userId),
    findTagIdsByName: (query) => tags.findTagIdsByName(userId, query),
    insertTag: (id, name) => tags.insertTag(id, userId, name),
    renameTag: (id, name) => tags.renameTag(id, name),
    deleteAllTags: () => tags.deleteAllTags(userId),
    deleteTag: (id) => tags.deleteTag(id),
    restoreTag: (row) => tags.restoreTag(row),
  };
}
