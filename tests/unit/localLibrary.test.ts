import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";

import type { Pair } from "@/constants";
import { isStoredAlready, mayHaveArrived } from "@/data/ids";
import { isAccountFull } from "@/data/limits";
import {
  clearLocalLibrary,
  localCounts,
  localLibrary,
  MAX_LOCAL_TAGS,
  replaceLocalLibrary,
  stamp,
} from "@/data/localLibrary";

// The library kept in the browser answers as the account's does: same order, same paging, same errors for the same
// mistakes, so the Word Editor and the game work on it unchanged.

const lib = localLibrary();
const pair = (word1: string, word2: string, extra: Partial<Pair> = {}) =>
  ({ id: crypto.randomUUID(), word1, word2, tag_ids: [], user_id: "local", ...extra }) as Pair;

beforeEach(async () => {
  await clearLocalLibrary();
});

describe("pairs", () => {
  it("are kept and come back newest first, the id breaking ties", async () => {
    const same = "2026-12-01T10:00:00.000Z";
    await lib.insertPairs([
      { ...pair("a", "1"), id: "00000000-0000-4000-8000-000000000001", created_at: same },
      { ...pair("b", "2"), id: "00000000-0000-4000-8000-000000000002", created_at: same },
    ]);
    await lib.insertPair(pair("c", "3"));
    const { data } = await lib.fetchAllPairs();
    expect(data!.map((p) => p.word1)).toEqual(["c", "b", "a"]);
    expect((await lib.countPairs()).count).toBe(3);
  });

  it("page the way the account's do, also after the last one loaded", async () => {
    const rows = Array.from({ length: 7 }, (_, i) => pair(`w${i}`, `v${i}`, { created_at: `2026-12-0${i + 1}T00:00:00Z` }));
    await lib.insertPairs(rows);
    const first = (await lib.fetchPairsPage(0, 2)).data!;
    expect(first.map((p) => p.word1)).toEqual(["w6", "w5", "w4"]);
    const last = first.at(-1)!;
    const next = (await lib.fetchPairsAfter({ created_at: last.created_at!, id: last.id }, 3)).data!;
    expect(next.map((p) => p.word1)).toEqual(["w3", "w2", "w1"]);
  });

  it("are found by either word, ignoring case, or by a tag", async () => {
    await lib.insertPairs([pair("Katze", "cat"), pair("Hund", "dog", { tag_ids: ["t1"] }), pair("Baum", "tree")]);
    expect((await lib.searchPairs("KAT", [])).data!.map((p) => p.word1)).toEqual(["Katze"]);
    expect((await lib.searchPairs("zzz", ["t1"])).data!.map((p) => p.word1)).toEqual(["Hund"]);
  });

  it("change and go, and a deleted one comes back as it was", async () => {
    const p = pair("one", "eins");
    await lib.insertPair(p);
    await lib.updatePair(p.id, { word2: "uno" });
    const [deleted] = (await lib.deletePair(p.id)).data!;
    expect(deleted.word2).toBe("uno");
    expect((await lib.countPairs()).count).toBe(0);
    await lib.insertPairs([deleted]);
    expect((await lib.fetchAllPairs()).data![0]).toEqual(deleted);
  });

  it("refuse what the database refuses, with its codes", async () => {
    const p = pair("one", "eins");
    await lib.insertPair(p);
    const twice = await lib.insertPair(p);
    expect(isStoredAlready(twice.error!)).toBe(true);
    const long = await lib.insertPair(pair("x".repeat(36), "y"));
    expect(long.error!.code).toBe("23514");
    expect(isAccountFull(long.error!)).toBe(false);
    // Nothing travels, so a failed change never "may have arrived".
    expect(mayHaveArrived(long.error!)).toBe(false);
  });

  it("stop at 25,000, all of a batch or none", async () => {
    const many = Array.from({ length: 25_000 }, (_, i) => pair(`w${i}`, "x"));
    expect((await lib.insertPairs(many)).error).toBeNull();
    const more = await lib.insertPairs([pair("one", "more")]);
    expect(isAccountFull(more.error!)).toBe(true);
    expect((await lib.countPairs()).count).toBe(25_000);
  }, 60_000);

  it("are deleted many at a time, with their rows to bring them back", async () => {
    const rows = [pair("a", "1"), pair("b", "2"), pair("c", "3")];
    await lib.insertPairs(rows);
    const { error, deletedIds, rows: gone } = await lib.deletePairs([rows[0].id, rows[2].id]);
    expect(error).toBeNull();
    expect(deletedIds).toEqual([rows[0].id, rows[2].id]);
    expect(gone.map((p) => p.word1).sort()).toEqual(["a", "c"]);
    expect((await lib.fetchAllPairs()).data!.map((p) => p.word1)).toEqual(["b"]);
  });
});

describe("tags", () => {
  it("have one name each, and come newest first in the editor", async () => {
    await lib.insertTag("t1", "Food");
    await new Promise((r) => setTimeout(r, 2));
    await lib.insertTag("t2", "Verbs");
    const again = await lib.insertTag("t3", "Food");
    expect(again.error!.code).toBe("23505");
    expect(isStoredAlready(again.error!)).toBe(false); // a name, not this very row
    expect((await lib.fetchTagsNewestFirst()).data!.map((t) => t.name)).toEqual(["Verbs", "Food"]);
    expect((await lib.renameTag("t2", "Food")).error!.code).toBe("23505");
    expect((await lib.findTagIdsByName("ERB")).data).toEqual([{ id: "t2" }]);
  });

  it("stop at 200", async () => {
    for (let i = 0; i < MAX_LOCAL_TAGS; i++) await lib.insertTag(`t${i}`, `tag ${i}`);
    expect(isAccountFull((await lib.insertTag("x", "one more")).error!)).toBe(true);
  });

  it("are counted, taken off every pair and put back", async () => {
    const rows = [pair("a", "1", { tag_ids: ["t1", "t2"] }), pair("b", "2", { tag_ids: ["t1"] }), pair("c", "3")];
    await lib.insertPairs(rows);
    expect((await lib.countTagUse()).data).toEqual({ t1: 2, t2: 1 });
    const { ids } = await lib.removeTagFromAllPairs("t1");
    expect(ids.sort()).toEqual([rows[0].id, rows[1].id].sort());
    expect((await lib.countTagUse()).data).toEqual({ t2: 1 });
    expect(await lib.addTagToPairs(ids, "t1")).toBeNull();
    expect((await lib.countTagUse()).data).toEqual({ t1: 2, t2: 1 });
    await lib.clearTagsFromAllPairs();
    expect((await lib.countTagUse()).data).toEqual({});
  });
});

describe("the whole library", () => {
  it("is replaced in one go and counted", async () => {
    await lib.insertPair(pair("old", "alt"));
    await replaceLocalLibrary(
      [pair("new", "neu", { created_at: "2026-01-01T00:00:00+00:00", user_id: "someone" })],
      [{ id: "t", name: "Tag", user_id: "someone", created_at: "2026-01-01T00:00:00Z" }],
    );
    expect(await localCounts()).toEqual({ pairs: 1, tags: 1 });
    const [only] = (await lib.fetchAllPairs()).data!;
    expect(only.user_id).toBe("local");
    expect(only.created_at).toBe("2026-01-01T00:00:00.000000Z");
  });
});

describe("stamp", () => {
  it("writes times with microseconds, so they sort as text", () => {
    expect(stamp("2026-12-18T10:00:00.123Z")).toBe("2026-12-18T10:00:00.123000Z");
    expect(stamp("2026-12-18T10:00:00.123456Z")).toBe("2026-12-18T10:00:00.123456Z");
    expect(stamp("2026-12-18T10:00:00.123Z") < stamp("2026-12-18T10:00:00.123456Z")).toBe(true);
  });
});
