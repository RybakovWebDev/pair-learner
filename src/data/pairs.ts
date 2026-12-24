// Every query on the `word-pairs` table. Each function returns the Supabase query itself, so callers await it and get
// `{ data, error }` as before. Row-level security limits every query to the signed-in user's rows; the `user_id`
// filters are there anyway so each query says what it reads.
import type { PostgrestError } from "@supabase/supabase-js";

import type { Pair } from "@/constants";
import { supabase } from "@/utils/supabase/client";

const pairs = () => supabase.from("word-pairs");

// Values inside a PostgREST `or(...)` filter must be double-quoted when they contain , ( or ), with " and \ escaped by a
// backslash. Unquoted, a comma in the search text split the filter and the request failed.
const quoteFilterValue = (value: string) => `"${value.replace(/["\\]/g, "\\$&")}"`;

/** "Contains `text`", for `ilike`, with the text as it is: % and _ would mean "anything" and "any character", and \ escapes
 * them. Supabase itself turns * into "anything" and that can't be escaped, so * stands for any one character. */
export const containsPattern = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&").replace(/\*/g, "_")}%`;

/** How many pairs the user has. */
export const countPairs = (userId: string) => pairs().select("*", { count: "exact", head: true }).eq("user_id", userId);

/** One page of the user's pairs, newest first. `id` breaks ties: pairs from one import share a `created_at`, and
 * without a tie-breaker Postgres orders them differently per page, so pages overlap and skip pairs. */
export const fetchPairsPage = (userId: string, from: number, to: number) =>
  pairs()
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .range(from, to);

/** The pair a page ends with: the next page starts after it. */
export type PageCursor = { created_at: string; id: string };

/** The next page of the user's pairs after `after` (the last pair already loaded), in the same order as
 * `fetchPairsPage`. Asking for pairs older than the last one, instead of rows 30-59, keeps pages right when pairs are
 * added, deleted or imported in between: they used to shift the rows, so a pair showed twice or never. */
export const fetchPairsAfter = (userId: string, after: PageCursor, limit: number) =>
  pairs()
    .select("*")
    .eq("user_id", userId)
    .or(
      `created_at.lt.${quoteFilterValue(after.created_at)},and(created_at.eq.${quoteFilterValue(after.created_at)},id.lt.${after.id})`,
    )
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

// The API returns at most 2,000 rows per request, so lists that can be longer load in batches. The query must have a
// stable order (id breaks created_at ties) so batches don't overlap. A batch shorter than PAIRS_BATCH_SIZE is the last.
const PAIRS_BATCH_SIZE = 1000;
/** After a full first batch, this many are asked for at the same time: one by one, each would wait for the one before. */
const BATCHES_AT_ONCE = 5;

type Batch<Row> = PromiseLike<{ data: Row[] | null; error: PostgrestError | null }>;

async function fetchInBatches<Row>(batch: (from: number, to: number) => Batch<Row>, isWanted = () => true) {
  const all: Row[] = [];
  for (let next = 0; ; ) {
    const starts = Array.from({ length: next === 0 ? 1 : BATCHES_AT_ONCE }, (_, i) => next + i * PAIRS_BATCH_SIZE);
    const answers = await Promise.all(starts.map((from) => batch(from, from + PAIRS_BATCH_SIZE - 1)));
    for (const { data, error } of answers) {
      if (error) return { data: null, error };
      const rows = data ?? [];
      all.push(...rows);
      if (rows.length < PAIRS_BATCH_SIZE) return { data: all, error: null };
    }
    if (!isWanted()) return { data: all, error: null };
    next += starts.length * PAIRS_BATCH_SIZE;
  }
}

/** All of the user's pairs, however many there are. */
export const fetchAllPairs = (userId: string) => fetchInBatches<Pair>((from, to) => fetchPairsPage(userId, from, to));

/** All of the user's pairs with `query` in either word, or with any of `tagIds`, newest first. Once `isWanted` says no
 * (another search has started) it doesn't load any more of them. */
export const searchPairs = (userId: string, query: string, tagIds: string[], isWanted?: () => boolean) =>
  fetchInBatches<Pair>((from, to) =>
    pairs()
      .select("*")
      .eq("user_id", userId)
      .or(
        `word1.ilike.${quoteFilterValue(containsPattern(query))},word2.ilike.${quoteFilterValue(containsPattern(query))}${
          tagIds.length > 0 ? `,tag_ids.ov.{${tagIds.join(",")}}` : ""
        }`,
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
    isWanted,
  );

/** Adds a pair under an id made here (`newId`) and returns the inserted row (as a one-item array). */
export const insertPair = (pair: Pair) => pairs().insert(pair).select();

/** Adds several pairs in one request (all of them or none) and returns the inserted rows. At most 2,000, the API's limit
 * for returned rows. */
export const insertPairs = (newPairs: Omit<Pair, "id">[]) => pairs().insert(newPairs).select();

/** The tags a pair has right now, as a list of one row, or none if the pair is gone. */
export const fetchTagsOfPair = (id: string) => pairs().select("id, tag_ids").eq("id", id);

/** Saves changed columns of a pair. */
export const updatePair = (id: string, fields: Partial<Omit<Pair, "id">>) => pairs().update(fields).eq("id", id);

/** Deletes a pair and returns its row (as a one-item array), to be able to bring it back. */
export const deletePair = (id: string) => pairs().delete().eq("id", id).select();

/** Deletes every pair the user has. */
export const deleteAllPairs = (userId: string) => pairs().delete().eq("user_id", userId);

/** Ids travel in the address, which can only be so long. */
const IDS_PER_REQUEST = 50;

/** Deletes pairs, 50 per request: their ids travel in the address, which can only be so long. If a request fails,
 * `deletedIds` has the ones that were deleted before it. `rows` are the deleted rows, to be able to bring them back. */
export async function deletePairs(ids: string[]) {
  const rows: Pair[] = [];
  for (let from = 0; from < ids.length; from += IDS_PER_REQUEST) {
    const { data, error } = await pairs().delete().in("id", ids.slice(from, from + IDS_PER_REQUEST)).select();
    if (error) return { error, deletedIds: ids.slice(0, from), rows };
    rows.push(...((data as Pair[] | null) ?? []));
  }
  return { error: null, deletedIds: ids, rows };
}

/** Strips a deleted tag's id from every pair that still has it, including pairs not loaded on the page. Each pair gets
 * its own update of just `tag_ids` (an upsert would re-create a pair deleted meanwhile), a few at a time. All the pairs
 * are read before the first update, because an updated pair no longer matches and would shift the next batch. Returns the
 * ids of the pairs that had it, also when it breaks off. */
export async function removeTagFromAllPairs(userId: string, tagId: string) {
  const { data, error } = await fetchInBatches<Pick<Pair, "id" | "tag_ids">>((from, to) =>
    pairs().select("id, tag_ids").eq("user_id", userId).contains("tag_ids", [tagId]).order("id").range(from, to),
  );
  if (error) return { ids: [], error };
  const ids = data.map((pair) => pair.id);
  return { ids, error: await updateTags(data.map((pair) => ({ id: pair.id, tag_ids: pair.tag_ids.filter((id) => id !== tagId) }))) };
}

/** Puts a tag back on the pairs with these ids that are still there. */
export async function addTagToPairs(ids: string[], tagId: string): Promise<PostgrestError | null> {
  for (let from = 0; from < ids.length; from += IDS_PER_REQUEST) {
    const { data, error } = await pairs().select("id, tag_ids").in("id", ids.slice(from, from + IDS_PER_REQUEST));
    if (error) return error;
    const without = (data as Pick<Pair, "id" | "tag_ids">[]).filter((pair) => !pair.tag_ids?.includes(tagId));
    const failed = await updateTags(without.map((pair) => ({ id: pair.id, tag_ids: [...(pair.tag_ids ?? []), tagId] })));
    if (failed) return failed;
  }
  return null;
}

/** Saves the tags of several pairs, a few at a time, up to the first error. */
async function updateTags(changes: Pick<Pair, "id" | "tag_ids">[]): Promise<PostgrestError | null> {
  const BATCH_SIZE = 10;
  for (let i = 0; i < changes.length; i += BATCH_SIZE) {
    const results = await Promise.all(changes.slice(i, i + BATCH_SIZE).map(({ id, tag_ids }) => updatePair(id, { tag_ids })));
    const failed = results.find((result) => result.error);
    if (failed) return failed.error;
  }
  return null;
}

/** How many pairs have each tag, by the tag's id. Reads only the tags of the pairs that have any. */
export async function countTagUse(userId: string) {
  const { data, error } = await fetchInBatches<Pick<Pair, "tag_ids">>((from, to) =>
    pairs().select("tag_ids").eq("user_id", userId).neq("tag_ids", "{}").order("id").range(from, to),
  );
  if (error) return { data: null, error };
  const counts: Record<string, number> = {};
  for (const { tag_ids } of data) for (const id of new Set(tag_ids)) counts[id] = (counts[id] ?? 0) + 1;
  return { data: counts, error: null };
}

/** Takes every tag off all of the user's pairs. */
export const clearTagsFromAllPairs = (userId: string) => pairs().update({ tag_ids: [] }).eq("user_id", userId);
