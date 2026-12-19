import "fake-indexeddb/auto";
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Pair, Tag } from "@/constants";
import type { Library } from "@/data/library";
import { clearLocalLibrary, localLibrary } from "@/data/localLibrary";
import {
  addStarter,
  directionTagName,
  entriesOf,
  packState,
  parseTable,
  readReceipts,
  removeStarter,
  savedTopics,
  STARTER_LANGUAGES,
  STARTER_TOPICS,
  topicTagName,
  withReceipts,
} from "@/data/starter";

// Starter packs: the app's rules (PairLearnerTests/StarterPackTests.swift), on the browser's library. What a pack made is
// remembered in this browser only, and removing a pack never takes a pair the person has made their own.

const table = parseTable(readFileSync("public/starter/Everyday.tsv", "utf8"));
const pack = { known: "en", learning: "de" };
const stored = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
});

let lib: Library;
beforeEach(async () => {
  stored.clear();
  await clearLocalLibrary();
  lib = withReceipts(localLibrary());
});

const all = async () => {
  const [pairs, tags] = await Promise.all([lib.fetchAllPairs(), lib.fetchTags()]);
  return { pairs: pairs.data as Pair[], tags: tags.data as Tag[] };
};
const add = async (concepts: string[], direction = pack) => {
  const result = await addStarter(lib, table, direction, new Set(concepts));
  expect(result.error).toBeNull();
  return result.added;
};
const removableNow = async (direction = pack) => {
  const state = await packState(lib, table, direction);
  if (!state.ok) throw new Error("no state");
  return state.removable;
};
const remove = async (ids: string[], direction = pack) => removeStarter(lib, table, direction, new Set(ids));
const tagNamed = async (name: string) => (await all()).tags.find((tag) => tag.name === name)!;
const ids = (pairs: Pair[]) => pairs.map((pair) => pair.id);
const everything = table.map((row) => row[0]);

describe("the table", () => {
  it("is the app's: 200 concepts, 10 topics, 12 languages", () => {
    expect(table).toHaveLength(200);
    expect(STARTER_LANGUAGES).toHaveLength(12);
    expect(new Set(table.map((row) => row[0])).size).toBe(200);
    expect(STARTER_TOPICS.map((topic) => table.filter((row) => row[1] === topic).length)).toEqual([25, 25, 20, 30, 25, 20, 20, 15, 10, 10]);
  });

  it("gives every direction 200 distinct words on each side that fit the editor", () => {
    for (const known of STARTER_LANGUAGES) {
      for (const learning of STARTER_LANGUAGES) {
        const rows = entriesOf(table, { known, learning });
        if (known === learning) {
          expect(rows).toEqual([]);
          continue;
        }
        expect(rows).toHaveLength(200);
        expect(new Set(rows.map((row) => row.first.toLowerCase())).size).toBe(200);
        expect(new Set(rows.map((row) => row.second.toLowerCase())).size).toBe(200);
        expect(rows.every((row) => row.first !== "" && row.second !== "" && [...row.first].length <= 35 && [...row.second].length <= 35)).toBe(true);
        expect(directionTagName({ known, learning }).length).toBeLessThanOrEqual(15);
      }
    }
  });

  it("keeps articles, accents and capitals as they are", () => {
    const water = entriesOf(table, pack).find((entry) => entry.id === "water")!;
    expect(water).toEqual({ id: "water", topic: "food", first: "water", second: "das Wasser" });
    expect(directionTagName({ known: "pt-BR", learning: "en" })).toBe("PT-BR → EN");
  });

  it("is no table when a column or a cell is missing", () => {
    expect(parseTable("id\ttopic\ten\nwater\tfood\twater")).toEqual([]);
    const text = readFileSync("public/starter/Everyday.tsv", "utf8");
    expect(parseTable(text.replace("water\tfood\t", "water\t"))).toEqual([]);
  });

  it("names every topic's tag within the editor's 15 characters", () => {
    for (const topic of STARTER_TOPICS) expect(topicTagName(topic).length, topic).toBeLessThanOrEqual(15);
  });
});

describe("adding", () => {
  it("tags the pairs with the direction and the topic, in the table's order", async () => {
    const added = await add(["water", "bread", "dog"]);
    expect(added.map((pair) => [pair.word1, pair.word2])).toEqual([
      ["water", "das Wasser"],
      ["bread", "das Brot"],
      ["dog", "der Hund"],
    ]);
    const { pairs, tags } = await all();
    expect(tags.map((tag) => tag.name).sort()).toEqual(["EN → DE", "Food and drinks", "Nature"]);
    const name = (id: string) => tags.find((tag) => tag.id === id)!.name;
    expect(pairs.map((pair) => [pair.word1, ...(pair.tag_ids ?? []).map(name)])).toEqual([
      ["water", "EN → DE", "Food and drinks"],
      ["bread", "EN → DE", "Food and drinks"],
      ["dog", "EN → DE", "Nature"],
    ]);
  });

  it("skips pairs that are there already, whoever made them, and leaves them as they are", async () => {
    await lib.insertTag("11111111-1111-4111-8111-111111111111", "Mine");
    await lib.insertPairs([{ word1: "Water", word2: "Das Wasser", tag_ids: ["11111111-1111-4111-8111-111111111111"], user_id: lib.userId }]);
    const before = (await all()).pairs;
    const added = await add(["water", "bread", "milk"]);
    expect(added.map((pair) => pair.word1)).toEqual(["bread", "milk"]);
    expect(await add(["water", "bread", "milk"])).toEqual([]);

    const state = await packState(lib, table, pack);
    expect(state.ok && [...state.inLibrary].sort()).toEqual(["bread", "milk", "water"]);
    expect((await remove(ids(await removableNow()))).count).toBe(2);
    const after = await all();
    expect(after.pairs).toEqual(before);
    expect(after.tags.map((tag) => tag.name)).toEqual(["Mine"]);
  });

  it("reuses a tag with the generated name, whoever made it, and never deletes it", async () => {
    await lib.insertTag("22222222-2222-4222-8222-222222222222", " food and drinks ");
    const first = await add(["water", "bread"]);
    const other = await add(["water"], { known: "en", learning: "es" });
    const { tags } = await all();
    expect(tags.map((tag) => tag.name).sort()).toEqual([" food and drinks ", "EN → DE", "EN → ES"]);
    expect(first[0].tag_ids![1]).toBe("22222222-2222-4222-8222-222222222222");
    expect(other[0].tag_ids![1]).toBe("22222222-2222-4222-8222-222222222222"); // one topic tag for every direction

    await remove(ids(first));
    await remove(ids(other), { known: "en", learning: "es" });
    const left = await all();
    expect(left.pairs).toEqual([]);
    expect(left.tags.map((tag) => tag.name)).toEqual([" food and drinks "]);
  });

  it("adding again after removing reuses the tags an edited word kept", async () => {
    const [water, bread, milk] = await add(["water", "bread", "milk"]);
    await lib.updatePair(water.id, { word1: "water!" });
    expect((await remove([water.id, bread.id, milk.id])).count).toBe(2);
    expect((await all()).tags).toHaveLength(2); // still on "water!"

    const again = await add(["water", "bread", "milk"]);
    expect(again).toHaveLength(3);
    const { tags } = await all();
    expect(tags.map((tag) => tag.name).sort()).toEqual(["EN → DE", "Food and drinks"]); // no "EN → DE 2"
    expect(again.every((pair) => pair.tag_ids!.join() === water.tag_ids!.join())).toBe(true);

    expect((await remove(ids(again))).count).toBe(3);
    expect((await all()).tags).toHaveLength(2);
  });

  it("stops at the library's limit of 20,000 pairs before anything is written", async () => {
    const full = { ...lib, fetchAllPairs: async () => ({ data: new Array(19_999).fill({ id: "x", word1: "a", word2: "b" }) as Pair[], error: null }) };
    const result = await addStarter(full as Library, table, pack, new Set(["water", "bread"]));
    expect(result).toEqual({ added: [], error: "Your library is full. Importing can fill it up to 20,000 pairs." });
    expect((await all()).tags).toEqual([]);
  });
});

describe("removing", () => {
  it("takes only confirmed pairs that are still unchanged", async () => {
    const [water, bread, milk, cheese] = await add(["water", "bread", "milk", "cheese"]);
    await lib.insertPairs([{ word1: "dog", word2: "der Hund", tag_ids: [], user_id: lib.userId }]); // their own
    expect(await removableNow()).toHaveLength(4);
    await lib.updatePair(milk.id, { word1: "my milk" });

    // Confirmed while all four could go; the check is made again at the moment of writing.
    const result = await remove([water.id, bread.id, milk.id]);
    expect(result).toEqual({ count: 2, error: null });
    const { pairs, tags } = await all();
    expect(pairs.map((pair) => pair.word1).sort()).toEqual(["cheese", "dog", "my milk"]);
    expect(ids(await removableNow())).toEqual([cheese.id]);
    expect(tags).toHaveLength(2);
  });

  it("never takes a pair again once its words were changed, even if they're changed back", async () => {
    const [water] = await add(["water", "bread"]);
    await lib.updatePair(water.id, { word1: "Water" });
    await lib.updatePair(water.id, { word1: "water" });
    expect((await removableNow()).map((pair) => pair.word1)).toEqual(["bread"]);
    // In Browse it still counts as there, so it isn't added twice.
    expect(await add(["water"])).toEqual([]);
  });

  it("takes nothing another browser added: the receipts stay here", async () => {
    const added = await add(["water", "bread"]);
    stored.clear(); // another browser, or this one's data cleared
    expect(await removableNow()).toEqual([]);
    expect((await remove(ids(added))).count).toBe(0);
    expect((await all()).pairs).toHaveLength(2);
  });

  it("remembers what a pack made across visits, but not for a pair that was deleted and brought back", async () => {
    const added = await add(everything);
    lib = withReceipts(localLibrary()); // a new visit
    expect(await removableNow()).toHaveLength(200);

    const water = added.find((pair) => pair.word1 === "water")!;
    const { data } = await lib.deletePair(water.id);
    await lib.insertPairs(data!); // Undo puts the very row back
    expect((await remove(ids(added))).count).toBe(199);
    const left = await all();
    expect(left.pairs.map((pair) => pair.word1)).toEqual(["water"]);
    expect(left.tags).toHaveLength(2);
  });

  it("is off for the whole set when the direction tag was renamed", async () => {
    const added = await add(["water", "bread"]);
    await lib.renameTag((await tagNamed("EN → DE")).id, "German");
    expect((await remove(ids(added))).count).toBe(0);
    expect((await all()).pairs).toHaveLength(2);
  });

  it("still takes the pairs of a pack tag that was deleted by hand", async () => {
    await add(everything);
    const town = await tagNamed("Around town");
    await lib.removeTagFromAllPairs(town.id);
    await lib.deleteTag(town.id);
    const water = (await all()).pairs.find((pair) => pair.word1 === "water")!;
    await lib.updatePair(water.id, { word1: "water!" });

    const eligible = await removableNow();
    expect(eligible).toHaveLength(199);
    expect(savedTopics(entriesOf(table, pack), eligible).map((group) => group.topic)).toContain("town");
    expect((await remove(ids(eligible))).count).toBe(199);
    expect((await all()).pairs.map((pair) => pair.word1)).toEqual(["water!"]);
  });

  it("keeps a pair the pack's when a pack tag is unticked or ticked again, not when a tag of their own is ticked", async () => {
    const [water, bread, milk] = await add(["water", "bread", "milk"]);
    await lib.insertTag("33333333-3333-4333-8333-333333333333", "Mine");
    await lib.updatePair(water.id, { tag_ids: [water.tag_ids![0]] }); // the topic tag unticked
    await lib.updatePair(bread.id, { tag_ids: [...bread.tag_ids!, "33333333-3333-4333-8333-333333333333"] });
    await lib.updatePair(milk.id, { tag_ids: [] });
    await lib.updatePair(milk.id, { tag_ids: milk.tag_ids! }); // both unticked, then ticked again
    expect(ids(await removableNow()).sort()).toEqual([water.id, milk.id].sort());

    // Taking their own tag off again doesn't give the pair back to the pack.
    await lib.updatePair(bread.id, { tag_ids: bread.tag_ids! });
    expect(ids(await removableNow())).not.toContain(bread.id);
  });

  it("deletes a pack's tag that was deleted and brought back, with the pack", async () => {
    const [water] = await add(["water"]);
    const direction = await tagNamed("EN → DE");
    const { ids: had } = await lib.removeTagFromAllPairs(direction.id);
    const { data } = await lib.deleteTag(direction.id);
    await lib.restoreTag(data![0]); // Undo
    await lib.addTagToPairs(had, direction.id);
    expect((await remove([water.id])).count).toBe(1);
    expect((await all()).tags).toEqual([]);
  });

  it("makes a pair theirs when Undo puts a tag of their own back on it", async () => {
    const [water] = await add(["water"]);
    await lib.insertTag("44444444-4444-4444-8444-444444444444", "Mine");
    await lib.addTagToPairs([water.id], "44444444-4444-4444-8444-444444444444");
    expect(await removableNow()).toEqual([]);
  });

  it("forgets everything when all pairs are deleted", async () => {
    await add(["water", "bread"]);
    await lib.deleteAllPairs();
    expect(readReceipts(lib.userId).origins).toEqual({});
  });
});

describe("the Added tab", () => {
  it("groups what can be removed by topic, apart from what's only there", async () => {
    await lib.insertPairs([{ word1: "Water", word2: "das wasser", tag_ids: [], user_id: lib.userId }]);
    const added = await add(["water", "bread", "milk", "dog"]);
    const milk = added.find((pair) => pair.word1 === "milk")!;
    await lib.updatePair(milk.id, { word1: "fresh milk" });

    const groups = savedTopics(entriesOf(table, pack), await removableNow());
    expect(groups.map((group) => group.topic)).toEqual(["food", "nature"]);
    expect(groups[0].ids).toEqual([added.find((pair) => pair.word1 === "bread")!.id]);

    expect((await remove(groups[0].ids)).count).toBe(1);
    const left = await all();
    expect(left.pairs.map((pair) => pair.word1).sort()).toEqual(["Water", "dog", "fresh milk"]);
    expect(left.tags).toHaveLength(3); // the food tag is still on "fresh milk"
  });
});
