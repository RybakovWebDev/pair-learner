// The library of someone using the site without an account: kept in this browser only, in IndexedDB (the browser's own
// database, which holds far more than localStorage and survives restarts). It keeps the database's rules, so the editor's
// messages and a later move into an account work the same: at most 25,000 pairs and 200 tags, words of up to 35
// characters, one tag per name, newest pairs first. Every read goes to IndexedDB, so two tabs never see different
// libraries. A change counts only once its transaction has finished: nothing is reported as saved before it is.
import type { PostgrestError } from "@supabase/supabase-js";

import type { Pair, Tag } from "@/constants";
import { newId } from "@/data/ids";
import type { Answer, Library } from "@/data/library";
import type { PageCursor } from "@/data/pairs";

export const LOCAL_USER = "local";
export const MAX_LOCAL_PAIRS = 25_000;
export const MAX_LOCAL_TAGS = 200;
const MAX_WORD_LENGTH = 35;

const DB_NAME = "pair-learner";
const PAIRS = "pairs";
const TAGS = "tags";

type Store = typeof PAIRS | typeof TAGS;

/** An error in the shape Supabase gives, with its codes where the database has one, so the same checks recognise it.
 * Everything else has the code "local": it never "may have arrived" (`mayHaveArrived`), as nothing travels. */
export function localError(message: string, code = "local"): PostgrestError {
  return { name: "PostgrestError", message, code, details: "", hint: "" } as unknown as PostgrestError;
}

const full = (what: string, limit: number) =>
  localError(`This library has reached its limit of ${limit} rows in ${what}`, "23514");
const tooLong = (column: string) => localError(`violates check constraint "${column}_length_check"`, "23514");
const there = (constraint: string) => localError(`duplicate key value violates unique constraint "${constraint}"`, "23505");

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("This browser can't store data for the site."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PAIRS)) db.createObjectStore(PAIRS, { keyPath: "id" });
      if (!db.objectStoreNames.contains(TAGS)) db.createObjectStore(TAGS, { keyPath: "id" });
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      db.onclose = () => (opening = null);
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("The browser's storage couldn't be opened."));
    request.onblocked = () => reject(new Error("The browser's storage is in use by another tab."));
  });
  opening.catch(() => (opening = null));
  return opening;
}

/** Runs `work` in one transaction and answers once the transaction has finished (or failed: then nothing of it stays). */
async function transaction<T>(stores: Store[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T> | T) {
  const db = await open();
  const tx = db.transaction(stores, mode);
  const finished = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("The change couldn't be saved in this browser."));
    tx.onerror = () => reject(tx.error ?? new Error("The change couldn't be saved in this browser."));
  });
  let result: T;
  try {
    result = await work(tx);
  } catch (error) {
    try {
      tx.abort();
    } catch {}
    await finished.catch(() => {});
    throw error;
  }
  await finished;
  return result;
}

const request = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

const all = <Row>(tx: IDBTransaction, store: Store) => request(tx.objectStore(store).getAll() as IDBRequest<Row[]>);
const one = <Row>(tx: IDBTransaction, store: Store, id: string) =>
  request(tx.objectStore(store).get(id) as IDBRequest<Row | undefined>);

/** A failure inside a transaction that should reach the caller as is (a full library, a name there already). */
class Refusal extends Error {
  constructor(readonly error: PostgrestError) {
    super(error.message);
  }
}

/** Turns what happened into Supabase's `{ data, error }`. */
async function answer<Data>(work: () => Promise<Data>): Promise<Answer<Data>> {
  try {
    return { data: await work(), error: null };
  } catch (error) {
    if (error instanceof Refusal) return { data: null, error: error.error };
    console.error("Browser storage:", error);
    return { data: null, error: localError(error instanceof Error ? error.message : String(error)) };
  }
}

const done = async (work: () => Promise<unknown>) => ({ error: (await answer(work)).error });

/** A time with microseconds, as Postgres writes them, so times compare as text. */
export function stamp(time = new Date().toISOString()) {
  const match = /^(.*T\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|[+-]\d\d:?\d\d)?$/.exec(time);
  if (!match) return time;
  // Another time zone: as UTC (Supabase gives "+00:00", which is UTC already).
  if (match[3] && !/^(Z|[+-]00:?00)$/.test(match[3])) return stamp(new Date(time).toISOString());
  const fraction = (match[2] ?? "").padEnd(6, "0").slice(0, 6);
  return `${match[1]}.${fraction}Z`;
}

/** Newest first, the id breaking ties, as the account's queries order them. */
const newestFirst = (a: Pair, b: Pair) =>
  a.created_at === b.created_at ? (a.id < b.id ? 1 : a.id > b.id ? -1 : 0) : a.created_at! < b.created_at! ? 1 : -1;

const sortedPairs = async (tx: IDBTransaction) => (await all<Pair>(tx, PAIRS)).sort(newestFirst);

function checkWords(pair: Partial<Pair>) {
  if (pair.word1 !== undefined && [...pair.word1].length > MAX_WORD_LENGTH) throw new Refusal(tooLong("word1"));
  if (pair.word2 !== undefined && [...pair.word2].length > MAX_WORD_LENGTH) throw new Refusal(tooLong("word2"));
}

function asStored(pair: Omit<Pair, "id"> & { id?: string }, now: string): Pair {
  return {
    ...pair,
    id: pair.id ?? newId(),
    user_id: LOCAL_USER,
    tag_ids: pair.tag_ids ?? [],
    created_at: pair.created_at ? stamp(pair.created_at) : now,
  } as Pair;
}

async function putPairs(tx: IDBTransaction, rows: (Omit<Pair, "id"> & { id?: string })[]) {
  const store = tx.objectStore(PAIRS);
  const ids = new Set(await request(store.getAllKeys()));
  if (ids.size + rows.length > MAX_LOCAL_PAIRS) throw new Refusal(full(PAIRS, MAX_LOCAL_PAIRS));
  const now = stamp();
  const stored = rows.map((row) => asStored(row, now));
  for (const row of stored) {
    checkWords(row);
    if (ids.has(row.id)) throw new Refusal(there("word-pairs_pkey"));
    ids.add(row.id);
  }
  for (const row of stored) store.add(row);
  return stored;
}

async function putTag(tx: IDBTransaction, row: Tag) {
  const tags = await all<Tag>(tx, TAGS);
  if (tags.some((tag) => tag.id === row.id)) throw new Refusal(there("tags_pkey"));
  if (tags.some((tag) => tag.name === row.name)) throw new Refusal(there("tags_user_id_name_key"));
  if (tags.length >= MAX_LOCAL_TAGS) throw new Refusal(full(TAGS, MAX_LOCAL_TAGS));
  const stored = { ...row, user_id: LOCAL_USER, created_at: row.created_at ? stamp(row.created_at) : stamp() };
  tx.objectStore(TAGS).add(stored);
  return stored as Tag;
}

const contains = (text: string, query: string) => text.toLowerCase().includes(query.toLowerCase());

/** This browser's library. */
export function localLibrary(): Library {
  return {
    kind: "local",
    userId: LOCAL_USER,
    countPairs: async () => {
      const { data, error } = await answer(() => transaction([PAIRS], "readonly", (tx) => request(tx.objectStore(PAIRS).count())));
      return { count: data, error };
    },
    fetchPairsPage: (from, to) =>
      answer(() => transaction([PAIRS], "readonly", async (tx) => (await sortedPairs(tx)).slice(from, to + 1))),
    fetchPairsAfter: (after: PageCursor, limit) =>
      answer(() =>
        transaction([PAIRS], "readonly", async (tx) => {
          const at = stamp(after.created_at);
          return (await sortedPairs(tx))
            .filter((pair) => pair.created_at! < at || (pair.created_at === at && pair.id < after.id))
            .slice(0, limit);
        }),
      ),
    fetchAllPairs: () => answer(() => transaction([PAIRS], "readonly", sortedPairs)),
    searchPairs: (query, tagIds) =>
      answer(() =>
        transaction([PAIRS], "readonly", async (tx) =>
          (await sortedPairs(tx)).filter(
            (pair) =>
              contains(pair.word1, query) || contains(pair.word2, query) || pair.tag_ids.some((id) => tagIds.includes(id)),
          ),
        ),
      ),
    insertPair: (pair) => answer(() => transaction([PAIRS], "readwrite", (tx) => putPairs(tx, [pair]))),
    insertPairs: (rows) => answer(() => transaction([PAIRS], "readwrite", (tx) => putPairs(tx, rows))),
    fetchTagsOfPair: (id) =>
      answer(() =>
        transaction([PAIRS], "readonly", async (tx) => {
          const pair = await one<Pair>(tx, PAIRS, id);
          return pair ? [{ id, tag_ids: pair.tag_ids }] : [];
        }),
      ),
    updatePair: (id, fields) =>
      done(() =>
        transaction([PAIRS], "readwrite", async (tx) => {
          const pair = await one<Pair>(tx, PAIRS, id);
          if (!pair) return; // as an update that matches no row
          checkWords(fields);
          tx.objectStore(PAIRS).put({ ...pair, ...fields, id });
        }),
      ),
    deletePair: (id) =>
      answer(() =>
        transaction([PAIRS], "readwrite", async (tx) => {
          const pair = await one<Pair>(tx, PAIRS, id);
          if (!pair) return [];
          tx.objectStore(PAIRS).delete(id);
          return [pair];
        }),
      ),
    deletePairs: async (ids) => {
      const { data, error } = await answer(() =>
        transaction([PAIRS], "readwrite", async (tx) => {
          const rows: Pair[] = [];
          for (const id of ids) {
            const pair = await one<Pair>(tx, PAIRS, id);
            if (!pair) continue;
            rows.push(pair);
            tx.objectStore(PAIRS).delete(id);
          }
          return rows;
        }),
      );
      return error ? { error, deletedIds: [], rows: [] } : { error: null, deletedIds: ids, rows: data };
    },
    deleteAllPairs: () => done(() => transaction([PAIRS], "readwrite", (tx) => request(tx.objectStore(PAIRS).clear()))),
    removeTagFromAllPairs: async (tagId) => {
      const { data, error } = await answer(() =>
        transaction([PAIRS], "readwrite", async (tx) => {
          const having = (await all<Pair>(tx, PAIRS)).filter((pair) => pair.tag_ids.includes(tagId));
          for (const pair of having) tx.objectStore(PAIRS).put({ ...pair, tag_ids: pair.tag_ids.filter((id) => id !== tagId) });
          return having.map((pair) => pair.id);
        }),
      );
      return { ids: data ?? [], error };
    },
    addTagToPairs: async (ids, tagId) =>
      (
        await done(() =>
          transaction([PAIRS], "readwrite", async (tx) => {
            for (const id of ids) {
              const pair = await one<Pair>(tx, PAIRS, id);
              if (pair && !pair.tag_ids.includes(tagId)) tx.objectStore(PAIRS).put({ ...pair, tag_ids: [...pair.tag_ids, tagId] });
            }
          }),
        )
      ).error,
    countTagUse: () =>
      answer(() =>
        transaction([PAIRS], "readonly", async (tx) => {
          const counts: Record<string, number> = {};
          for (const { tag_ids } of await all<Pair>(tx, PAIRS)) for (const id of new Set(tag_ids)) counts[id] = (counts[id] ?? 0) + 1;
          return counts;
        }),
      ),
    clearTagsFromAllPairs: () =>
      done(() =>
        transaction([PAIRS], "readwrite", async (tx) => {
          for (const pair of await all<Pair>(tx, PAIRS)) if (pair.tag_ids.length) tx.objectStore(PAIRS).put({ ...pair, tag_ids: [] });
        }),
      ),
    fetchTags: () =>
      answer(() =>
        transaction([TAGS], "readonly", async (tx) =>
          (await all<Tag>(tx, TAGS)).sort((a, b) => (a.created_at! < b.created_at! ? -1 : a.created_at! > b.created_at! ? 1 : 0)),
        ),
      ),
    fetchTagsNewestFirst: () =>
      answer(() =>
        transaction([TAGS], "readonly", async (tx) =>
          (await all<Tag>(tx, TAGS)).sort((a, b) => (a.created_at! < b.created_at! ? 1 : a.created_at! > b.created_at! ? -1 : 0)),
        ),
      ),
    findTagIdsByName: (query) =>
      answer(() =>
        transaction([TAGS], "readonly", async (tx) =>
          (await all<Tag>(tx, TAGS)).filter((tag) => contains(tag.name, query)).map(({ id }) => ({ id })),
        ),
      ),
    insertTag: (id, name) =>
      answer(async () => [await transaction([TAGS], "readwrite", (tx) => putTag(tx, { id, name, user_id: LOCAL_USER } as Tag))]),
    renameTag: (id, name) =>
      done(() =>
        transaction([TAGS], "readwrite", async (tx) => {
          const tags = await all<Tag>(tx, TAGS);
          const tag = tags.find((t) => t.id === id);
          if (!tag) return;
          if (tags.some((t) => t.id !== id && t.name === name)) throw new Refusal(there("tags_user_id_name_key"));
          tx.objectStore(TAGS).put({ ...tag, name });
        }),
      ),
    deleteAllTags: () => done(() => transaction([TAGS], "readwrite", (tx) => request(tx.objectStore(TAGS).clear()))),
    deleteTag: (id) =>
      answer(() =>
        transaction([TAGS], "readwrite", async (tx) => {
          const tag = await one<Tag>(tx, TAGS, id);
          if (!tag) return [];
          tx.objectStore(TAGS).delete(id);
          return [tag];
        }),
      ),
    restoreTag: (row) => answer(async () => [await transaction([TAGS], "readwrite", (tx) => putTag(tx, row))]),
  };
}

/** How many pairs and tags this browser holds, or null when its storage can't be read. */
export async function localCounts(): Promise<{ pairs: number; tags: number } | null> {
  try {
    return await transaction([PAIRS, TAGS], "readonly", async (tx) => ({
      pairs: await request(tx.objectStore(PAIRS).count()),
      tags: await request(tx.objectStore(TAGS).count()),
    }));
  } catch {
    return null;
  }
}

/** Puts a whole library in this browser in place of what's there, in one transaction (keeping a copy at sign-out). */
export async function replaceLocalLibrary(pairs: Pair[], tags: Tag[]) {
  return done(() =>
    transaction([PAIRS, TAGS], "readwrite", async (tx) => {
      tx.objectStore(PAIRS).clear();
      tx.objectStore(TAGS).clear();
      for (const tag of tags) tx.objectStore(TAGS).add({ ...tag, user_id: LOCAL_USER, created_at: stamp(tag.created_at ?? undefined) });
      for (const pair of pairs)
        tx.objectStore(PAIRS).add({ ...pair, user_id: LOCAL_USER, tag_ids: pair.tag_ids ?? [], created_at: stamp(pair.created_at ?? undefined) });
    }),
  );
}

/** Empties this browser's library. */
export const clearLocalLibrary = () => replaceLocalLibrary([], []);

/** Asks the browser not to clear the site's storage when it runs low on space. Browsers decide by themselves (Safari
 * keeps it while the site is used, or added to the Home Screen); the answer only says what was granted. */
export async function askToKeepStorage() {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
