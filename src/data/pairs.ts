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

type Batch<Row> = PromiseLike<{ data: Row[] | null; error: PostgrestError | null }>;

async function fetchInBatches<Row>(batch: (from: number, to: number) => Batch<Row>) {
  const all: Row[] = [];
  for (let from = 0; ; from += PAIRS_BATCH_SIZE) {
    const { data, error } = await batch(from, from + PAIRS_BATCH_SIZE - 1);
    if (error) return { data: null, error };
    const rows = data ?? [];
    all.push(...rows);
    if (rows.length < PAIRS_BATCH_SIZE) return { data: all, error: null };
  }
}

/** All of the user's pairs, however many there are. */
export const fetchAllPairs = (userId: string) => fetchInBatches<Pair>((from, to) => fetchPairsPage(userId, from, to));

/** All of the user's pairs with `query` in either word, or with any of `tagIds`, newest first. */
export const searchPairs = (userId: string, query: string, tagIds: string[]) =>
  fetchInBatches<Pair>((from, to) =>
    pairs()
      .select("*")
      .eq("user_id", userId)
      .or(
        `word1.ilike.${quoteFilterValue(`%${query}%`)},word2.ilike.${quoteFilterValue(`%${query}%`)}${
          tagIds.length > 0 ? `,tag_ids.ov.{${tagIds.join(",")}}` : ""
        }`,
      )
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
  );

/** Adds a pair under an id made here (`newId`) and returns the inserted row (as a one-item array). */
export const insertPair = (pair: Pair) => pairs().insert(pair).select();

/** Adds several pairs in one request (all of them or none) and returns the inserted rows. At most 2,000, the API's limit
 * for returned rows. */
export const insertPairs = (newPairs: Omit<Pair, "id">[]) => pairs().insert(newPairs).select();

/** Saves changed columns of a pair. */
export const updatePair = (id: string, fields: Partial<Omit<Pair, "id">>) => pairs().update(fields).eq("id", id);

export const deletePair = (id: string) => pairs().delete().eq("id", id);

/** Deletes every pair the user has. */
export const deleteAllPairs = (userId: string) => pairs().delete().eq("user_id", userId);

/** Deletes pairs, 50 per request: their ids travel in the address, which can only be so long. If a request fails,
 * `deletedIds` has the ones that were deleted before it. */
export async function deletePairs(ids: string[]) {
  const BATCH_SIZE = 50;
  for (let from = 0; from < ids.length; from += BATCH_SIZE) {
    const { error } = await pairs().delete().in("id", ids.slice(from, from + BATCH_SIZE));
    if (error) return { error, deletedIds: ids.slice(0, from) };
  }
  return { error: null, deletedIds: ids };
}

/** Strips a deleted tag's id from every pair that still has it, including pairs not loaded on the page. Each pair gets
 * its own update of just `tag_ids` (an upsert would re-create a pair deleted meanwhile), a few at a time. All the pairs
 * are read before the first update, because an updated pair no longer matches and would shift the next batch. */
export async function removeTagFromAllPairs(userId: string, tagId: string) {
  const { data, error } = await fetchInBatches<Pick<Pair, "id" | "tag_ids">>((from, to) =>
    pairs().select("id, tag_ids").eq("user_id", userId).contains("tag_ids", [tagId]).order("id").range(from, to),
  );
  if (error) throw error;

  const BATCH_SIZE = 10;
  for (let i = 0; i < data.length; i += BATCH_SIZE) {
    const results = await Promise.all(
      data
        .slice(i, i + BATCH_SIZE)
        .map((pair) => updatePair(pair.id, { tag_ids: pair.tag_ids.filter((id) => id !== tagId) })),
    );
    const failed = results.find((result) => result.error);
    if (failed) throw failed.error;
  }
}

/** Takes every tag off all of the user's pairs. */
export const clearTagsFromAllPairs = (userId: string) => pairs().update({ tag_ids: [] }).eq("user_id", userId);
