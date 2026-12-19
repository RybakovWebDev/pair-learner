import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";

import type { Pair, Tag } from "@/constants";
import { clearLocalLibrary, localLibrary } from "@/data/localLibrary";
import {
  applyPlan,
  emptyLibrary,
  holdsNothingElse,
  planMerge,
  planReplace,
  readLibraryFile,
  readWholeLibrary,
  toContents,
  writeLibraryFile,
} from "@/data/libraryFile";

// The library file keeps everything exactly, and importing it is safe to do twice (the roadmap's acceptance test, run on
// the browser's library; the E2E test runs it through an account).

const lib = localLibrary();
const blob = (bytes: ArrayBuffer) => new Blob([bytes]);

beforeEach(async () => {
  await clearLocalLibrary();
});

const tricky = [
  { word1: "007", word2: "=SUM(A1:A2)", tags: ["Numbers, misc", 'Quote "q"'] },
  { word1: "TRUE", word2: "  spaced  ", tags: [] },
  { word1: "猫", word2: "кіт", tags: ["Numbers, misc"] },
];

describe("the file", () => {
  it("keeps every word as typed, several tags per pair and unused tags", async () => {
    const contents = { pairs: tricky, tags: ["Numbers, misc", 'Quote "q"', "Unused"] };
    const read = await readLibraryFile(blob(await writeLibraryFile(contents)));
    expect(read).toEqual({ kind: "library", contents, version: 1 });
  });

  it("tells a plain two-column list from a library", async () => {
    const XLSX = await import("xlsx");
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["cat", "gato"]]), "Sheet1");
    const plain = XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    expect(await readLibraryFile(blob(plain))).toEqual({ kind: "not-library" });
    expect(await readLibraryFile(new Blob(["not a spreadsheet at all \u0000\u0001"]))).toEqual({ kind: "not-library" });
  });

  it("turns tag ids into names, and leaves out ids of tags that are gone", () => {
    const tags: Tag[] = [
      { id: "b", name: "Second", user_id: "u", created_at: "2026-02-01T00:00:00Z" },
      { id: "a", name: "First", user_id: "u", created_at: "2026-01-01T00:00:00Z" },
    ];
    const pairs = [{ id: "p", word1: "x", word2: "y", tag_ids: ["a", "gone", "a"], user_id: "u" }] as Pair[];
    expect(toContents(pairs, tags)).toEqual({ pairs: [{ word1: "x", word2: "y", tags: ["First"] }], tags: ["First", "Second"] });
  });
});

describe("restoring", () => {
  it("brings back the whole library, in its order, and a second import adds nothing", async () => {
    const contents = { pairs: tricky, tags: ["Numbers, misc", 'Quote "q"', "Unused"] };
    const plan = planMerge(contents, { pairs: [], tags: [] });
    expect(plan).toMatchObject({ duplicates: 0, invalid: 0, pairsAfter: 3, tagsAfter: 3, tooMany: false });
    expect((await applyPlan(lib, plan)).error).toBeNull();

    const whole = await readWholeLibrary(lib);
    expect(toContents(whole.pairs!, whole.tags!)).toEqual(contents);

    const again = planMerge(contents, { pairs: whole.pairs!, tags: whole.tags! });
    expect(again).toMatchObject({ newPairs: [], newTags: [], tagChanges: [], duplicates: 3 });
  });

  it("adds a file's tags to a pair that's there already, and merges a pair that's twice in the file", async () => {
    await applyPlan(lib, planReplace({ pairs: [{ word1: "a", word2: "b", tags: [] }], tags: [] }));
    const { pairs, tags } = await readWholeLibrary(lib);
    const file = {
      pairs: [
        { word1: "a", word2: "b", tags: ["T"] },
        { word1: "c", word2: "d", tags: ["U"] },
        { word1: "c", word2: "d", tags: ["V"] },
        { word1: "", word2: "missing", tags: [] },
        { word1: "x".repeat(36), word2: "long", tags: [] },
      ],
      tags: [],
    };
    const plan = planMerge(file, { pairs: pairs!, tags: tags! });
    expect(plan).toMatchObject({ duplicates: 2, invalid: 2, newTags: ["T", "U", "V"] });
    expect(plan.newPairs).toEqual([{ word1: "c", word2: "d", tags: ["U", "V"] }]);
    expect(plan.tagChanges).toHaveLength(1);
    await applyPlan(lib, plan);
    const after = await readWholeLibrary(lib);
    expect(toContents(after.pairs!, after.tags!).pairs).toEqual([
      { word1: "c", word2: "d", tags: ["U", "V"] },
      { word1: "a", word2: "b", tags: ["T"] },
    ]);
  });

  it("says when the library would be too full, before anything changes", () => {
    const pairs = Array.from({ length: 25_001 }, (_, i) => ({ word1: `w${i}`, word2: "x", tags: [] }));
    expect(planReplace({ pairs, tags: [] }).tooMany).toBe(true);
  });

  it("replaces after emptying", async () => {
    await applyPlan(lib, planReplace({ pairs: [{ word1: "old", word2: "alt", tags: ["Old"] }], tags: [] }));
    await emptyLibrary(lib);
    await applyPlan(lib, planReplace({ pairs: [{ word1: "new", word2: "neu", tags: [] }], tags: ["New"] }));
    const { pairs, tags } = await readWholeLibrary(lib);
    expect(toContents(pairs!, tags!)).toEqual({ pairs: [{ word1: "new", word2: "neu", tags: [] }], tags: ["New"] });
  });

  // Replacing is offered for a file that adds nothing, to go back to an older backup. With a file that is the library
  // itself it would only delete everything and write it back (2026-12-19).
  describe("a file that adds nothing", () => {
    const contents = { pairs: tricky, tags: ["Numbers, misc", 'Quote "q"', "Unused"] };
    const restored = async () => {
      await applyPlan(lib, planReplace(contents));
      const whole = await readWholeLibrary(lib);
      return { pairs: whole.pairs!, tags: whole.tags! };
    };

    it("is the library itself: nothing to replace", async () => {
      const library = await restored();
      expect(holdsNothingElse(library, contents)).toBe(true);
      // The order of rows and of tags on a pair doesn't matter, nor a pair twice in the file.
      const shuffled = {
        pairs: [...tricky].reverse().map((pair) => ({ ...pair, tags: [...pair.tags].reverse() })).concat(tricky[1]),
        tags: [...contents.tags].reverse(),
      };
      expect(holdsNothingElse(library, shuffled)).toBe(true);
    });

    it("is an older backup when the library has a pair, a tag or a tag on a pair more", async () => {
      const library = await restored();
      await lib.insertPairs([{ word1: "later", word2: "später", tag_ids: [], user_id: lib.userId }]);
      expect(holdsNothingElse(await readBoth(), contents)).toBe(false);
      await clearLocalLibrary();

      const again = await restored();
      await lib.insertTag("11111111-1111-4111-8111-111111111111", "Later");
      expect(holdsNothingElse(await readBoth(), contents)).toBe(false);
      await clearLocalLibrary();

      const third = await restored();
      const unused = third.tags.find((tag) => tag.name === "Unused")!;
      const plain = third.pairs.find((pair) => pair.word1 === "TRUE")!;
      await lib.updatePair(plain.id, { tag_ids: [unused.id] });
      expect(holdsNothingElse(await readBoth(), contents)).toBe(false);
      expect(library.pairs).toHaveLength(3);
      expect(again.pairs).toHaveLength(3);
    });

    it("is an older backup when the library has the same pair twice", async () => {
      await restored();
      await lib.insertPairs([{ word1: "TRUE", word2: "  spaced  ", tag_ids: [], user_id: lib.userId }]);
      expect(holdsNothingElse(await readBoth(), contents)).toBe(false);
    });

    it("doesn't count ids of tags that are gone", async () => {
      const library = await restored();
      const pairs = library.pairs.map((pair) => ({ ...pair, tag_ids: [...(pair.tag_ids ?? []), "gone"] }));
      expect(holdsNothingElse({ pairs, tags: library.tags }, contents)).toBe(true);
    });
  });
});

async function readBoth() {
  const whole = await readWholeLibrary(lib);
  return { pairs: whole.pairs!, tags: whole.tags! };
}
