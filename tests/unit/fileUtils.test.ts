import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";

const { db } = await vi.hoisted(async () => {
  const { createFakeDatabase } = await import("../component/fakeDatabase");
  return { db: createFakeDatabase() };
});
vi.mock("@/utils/supabase/client", () => ({ supabase: db.client }));

import { cloudLibrary } from "@/data/library";
import { handleFileImport, MAX_FILE_SIZE, MAX_PAIRS, notesOf, pastedFile, planImport, saveImport } from "@/utils/fileUtils";

const user = "user-1";

const row = (word1: string, word2: string) => ({ id: `old-${word1}`, word1, word2, user_id: "user-1", tag_ids: [] });
/** The rows of each insert request, in order. */
const inserts = () => db.requests("insert").map((request) => request.rows);
/** The saved pairs in the order the editor lists them (newest first). */
const listed = () => [...db.rows("word-pairs")].sort((x, y) => (x.created_at < y.created_at ? 1 : -1)).map((r) => r.word1);

beforeEach(() => {
  db.reset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const csv = (content: string, name = "words.csv") => new File([content], name);

function xlsxFile(rows: string[][], name = "words.xlsx") {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Sheet1");
  const data = XLSX.write(book, { type: "array", bookType: "xlsx" });
  return new File([data], name);
}

describe("handleFileImport", () => {
  it("returns a silent failure when no file is given", async () => {
    const result = await handleFileImport(undefined as unknown as File, cloudLibrary(user));
    expect(result).toEqual({ success: false });
    expect(inserts()).toHaveLength(0);
  });

  it("rejects unsupported file extensions", async () => {
    const result = await handleFileImport(csv("a,b", "words.txt"), cloudLibrary(user));
    expect(result).toEqual({ success: false, error: "Please select a CSV or Excel file" });
    expect(inserts()).toHaveLength(0);
  });

  it("accepts extensions case-insensitively", async () => {
    const result = await handleFileImport(csv("cat,gato", "WORDS.CSV"), cloudLibrary(user));
    expect(result.success).toBe(true);
  });

  it("rejects files over 2 MB", async () => {
    const big = new File([new Uint8Array(MAX_FILE_SIZE + 1)], "big.csv");
    const result = await handleFileImport(big, cloudLibrary(user));
    expect(result).toEqual({ success: false, error: "File is too large. Maximum size is 2 MB." });
    expect(inserts()).toHaveLength(0);
  });

  it("imports CSV rows into word-pairs with the user id and no tags", async () => {
    const result = await handleFileImport(csv("cat,gato\ndog,perro"), cloudLibrary(user));

    expect(result).toMatchObject({ success: true, successMessage: "Success! Imported 2 pairs." });
    expect(inserts()).toHaveLength(1);
    expect(db.requests("insert")[0].table).toBe("word-pairs");
    expect(inserts()[0]).toMatchObject([
      { word1: "Cat", word2: "Gato", user_id: "user-1", tag_ids: [] },
      { word1: "Dog", word2: "Perro", user_id: "user-1", tag_ids: [] },
    ]);
  });

  it("returns the inserted rows from Supabase", async () => {
    const result = await handleFileImport(csv("cat,gato"), cloudLibrary(user));
    expect(result.success && result.insertedPairs).toMatchObject([
      { word1: "Cat", word2: "Gato", user_id: "user-1", tag_ids: [], id: expect.stringMatching(/^db-/) },
    ]);
  });

  it("trims whitespace and capitalizes only the first letter", async () => {
    await handleFileImport(csv("  hELLO  ,  wORLD \n"), cloudLibrary(user));
    expect(inserts()[0][0]).toMatchObject({ word1: "HELLO", word2: "WORLD" });
  });

  it("keeps only the first comma-separated value inside a cell", async () => {
    await handleFileImport(csv('"cat, kitty","gato, minino"'), cloudLibrary(user));
    expect(inserts()[0][0]).toMatchObject({ word1: "Cat", word2: "Gato" });
  });

  it("truncates words to 35 characters", async () => {
    const long = "a".repeat(50);
    await handleFileImport(csv(`${long},b`), cloudLibrary(user));
    expect(inserts()[0][0].word1).toBe("A" + "a".repeat(34));
  });

  it("skips rows where either word is empty", async () => {
    const result = await handleFileImport(csv("cat,gato\n,perro\nhouse,\nsun,sol"), cloudLibrary(user));
    expect(result).toMatchObject({ success: true, successMessage: "Success! Imported 2 pairs. Incomplete rows skipped: 2." });
    expect(inserts()[0].map((r) => r.word1)).toEqual(["Cat", "Sun"]);
  });

  it("skips rows where a word is empty before its first comma", async () => {
    const result = await handleFileImport(csv('cat,gato\n", kitty",perro\nhouse,", casa"\nsun,sol'), cloudLibrary(user));
    expect(result).toMatchObject({ success: true, successMessage: expect.stringContaining("Imported 2 pairs. Incomplete rows skipped: 2.") });
    expect(inserts()[0].map((r) => r.word1)).toEqual(["Cat", "Sun"]);
  });

  it.each([
    ["UTF-8", new TextEncoder().encode("tree,árbol\nfire,огонь\n学ぶ,🔥")],
    ["UTF-8 with a byte order mark", new TextEncoder().encode("\ufefftree,árbol\nfire,огонь\n学ぶ,🔥")],
  ])("reads accents, other alphabets and emoji in a %s CSV", async (_encoding, bytes) => {
    await handleFileImport(new File([bytes], "words.csv"), cloudLibrary(user));
    expect(inserts()[0].map((r) => [r.word1, r.word2])).toEqual([
      ["Tree", "Árbol"],
      ["Fire", "Огонь"],
      ["学ぶ", "🔥"],
    ]);
  });

  it("still reads accents in an older Windows (not UTF-8) CSV", async () => {
    await handleFileImport(new File([Uint8Array.from(Buffer.from("tree,árbol", "latin1"))], "words.csv"), cloudLibrary(user));
    expect(inserts()[0][0]).toMatchObject({ word1: "Tree", word2: "Árbol" });
  });

  it("keeps words within 35 characters when capitalizing makes them longer", async () => {
    await handleFileImport(xlsxFile([["ß".padEnd(35, "a"), "b"]]), cloudLibrary(user));
    expect(inserts()[0][0].word1).toBe("SS" + "a".repeat(33));
  });

  it("fails when no row has two words", async () => {
    const result = await handleFileImport(csv("cat,\n,perro"), cloudLibrary(user));
    expect(result).toEqual({
      success: false,
      error: "No valid word pairs found in file. Make sure each row has a word and its translation.",
    });
    expect(inserts()).toHaveLength(0);
  });

  it("rejects files where any row has more than two filled columns", async () => {
    const result = await handleFileImport(csv("cat,gato\ndog,perro,chien"), cloudLibrary(user));
    expect(result).toEqual({
      success: false,
      error: "File contains more than 2 columns. Please ensure your file has exactly two columns for word pairs.",
    });
    expect(inserts()).toHaveLength(0);
  });

  it("reports a failed insert", async () => {
    db.failNext("word-pairs", "insert");
    const result = await handleFileImport(csv("cat,gato"), cloudLibrary(user));
    expect(result).toEqual({ success: false, error: "Failed to import pairs. Please try again." });
  });

  it("imports .xlsx files", async () => {
    const result = await handleFileImport(
      xlsxFile([
        ["cat", "gato"],
        ["dog", "perro"],
      ]),
      cloudLibrary(user),
    );
    expect(result).toMatchObject({ success: true, successMessage: "Success! Imported 2 pairs." });
    expect(inserts()[0].map((r) => [r.word1, r.word2])).toEqual([
      ["Cat", "Gato"],
      ["Dog", "Perro"],
    ]);
  });
});

const numbered = (count: number, word = "w") => Array.from({ length: count }, (_, i) => `${word}${i},v${i}`).join("\n");

describe("large imports", () => {
  it("saves 500 pairs at a time and says how far it is", async () => {
    const progress = vi.fn();
    const result = await handleFileImport(csv(numbered(1200)), cloudLibrary(user), progress);
    expect(inserts().map((rows) => rows.length)).toEqual([500, 500, 200]);
    expect(progress.mock.calls).toEqual([[0, 1200], [500, 1200], [1000, 1200]]);
    expect(result).toMatchObject({ success: true, successMessage: "Success! Imported 1,200 pairs." });
    expect(result.insertedPairs).toHaveLength(1200);
  });

  it(`imports at most ${MAX_PAIRS} pairs, says how many didn't fit, and takes those the next time`, async () => {
    const file = csv(numbered(MAX_PAIRS + 50));
    expect(await handleFileImport(file, cloudLibrary(user))).toMatchObject({
      success: true,
      successMessage: "Success! Imported 5,000 pairs. 50 more didn't fit in one import. Import the file again to add them.",
    });
    expect(await handleFileImport(file, cloudLibrary(user))).toMatchObject({
      success: true,
      successMessage: "Success! Imported 50 pairs. Duplicates skipped: 5,000.",
    });
    expect(db.rows("word-pairs")).toHaveLength(MAX_PAIRS + 50);
  });

  it("keeps what was saved when it breaks off halfway, and the same file adds only the rest", async () => {
    const file = csv(numbered(1200));
    db.failNext("word-pairs", "insert", 1);
    const broken = await handleFileImport(file, cloudLibrary(user));
    expect(broken).toMatchObject({
      success: false,
      error: "Only 500 of 1,200 pairs were imported. Import the file again to add the rest.",
    });
    expect(broken.insertedPairs).toHaveLength(500);
    expect(await handleFileImport(file, cloudLibrary(user))).toMatchObject({
      successMessage: "Success! Imported 700 pairs. Duplicates skipped: 500.",
    });
    expect(new Set(listed()).size).toBe(1200);
  });
});

describe("pairs that are there already", () => {
  it("are skipped, whatever their capitals, also when the file repeats them", async () => {
    db.reset([row("cat", "GATO")]);
    const result = await handleFileImport(csv("Cat,gato\ndog,perro\nDOG,Perro\ncat,felino"), cloudLibrary(user));
    expect(result).toMatchObject({ successMessage: "Success! Imported 2 pairs. Duplicates skipped: 2." });
    expect(inserts()[0].map((r) => [r.word1, r.word2])).toEqual([
      ["Dog", "Perro"],
      ["Cat", "Felino"],
    ]);
  });

  it("says so when there's nothing new", async () => {
    db.reset([row("Cat", "Gato")]);
    const result = await handleFileImport(csv("cat,gato"), cloudLibrary(user));
    expect(result).toMatchObject({
      success: true,
      successMessage: "Nothing new to import: you already have all the pairs in this file.",
    });
    expect(inserts()).toHaveLength(0);
  });

  it("saves nothing when the library can't be checked", async () => {
    db.failNext("word-pairs", "select");
    const result = await handleFileImport(csv("cat,gato"), cloudLibrary(user));
    expect(result).toEqual({ success: false, error: "Failed to import pairs. Please try again." });
    expect(inserts()).toHaveLength(0);
  });
});

describe("the report", () => {
  it("counts shortened words, says '1 pair', and ignores blank rows", async () => {
    const result = await handleFileImport(csv(`"cat, kitty",${"g".repeat(40)}\n,\n`), cloudLibrary(user));
    expect(result).toMatchObject({ successMessage: "Success! Imported 1 pair. Words shortened: 2." });
  });
});

describe("order", () => {
  it("lists the pairs in the order of the file, above the ones that were there", async () => {
    db.reset([{ ...row("Old", "Viejo"), created_at: new Date().toISOString() }]);
    await handleFileImport(csv(numbered(1200)), cloudLibrary(user));
    expect(listed()).toEqual([...Array.from({ length: 1200 }, (_, i) => `W${i}`), "Old"]);
  });

  it("also when this computer's clock is behind", async () => {
    db.reset([{ ...row("Old", "Viejo"), created_at: new Date(Date.now() + 3_600_000).toISOString() }]);
    await handleFileImport(csv("cat,gato\ndog,perro"), cloudLibrary(user));
    expect(listed()).toEqual(["Cat", "Dog", "Old"]);
  });
});

describe("a full library", () => {
  const FULL = "Your library is full. Importing can fill it up to 20,000 pairs.";
  const library = (count: number) => Array.from({ length: count }, (_, i) => ({ ...row(`l${i}`, "x"), id: `l-${String(i).padStart(5, "0")}` }));

  it("takes what still fits and says what the limit is", async () => {
    db.reset(library(19_998));
    const result = await handleFileImport(csv(numbered(5)), cloudLibrary(user));
    expect(result).toMatchObject({
      success: true,
      successMessage: "Success! Imported 2 pairs. 3 more didn't fit: importing can fill your library up to 20,000 pairs.",
    });
  });

  it("takes nothing when there's no room", async () => {
    db.reset(library(20_000));
    expect(await handleFileImport(csv("cat,gato"), cloudLibrary(user))).toEqual({ success: false, error: FULL });
    expect(inserts()).toHaveLength(0);
  });

  it("also when it's the database that refuses", async () => {
    db.limitRows("word-pairs", 0);
    expect(await handleFileImport(csv("cat,gato"), cloudLibrary(user))).toMatchObject({ success: false, error: FULL });
  });
});

it("cleans characters the database refuses: a zero byte, and an emoji cut in half at the 35th character", async () => {
  await handleFileImport(xlsxFile([["ca\u0000t", `${"a".repeat(34)}🔥`]]), cloudLibrary(user));
  expect(inserts()[0][0]).toMatchObject({ word1: "Ca t", word2: "A" + "a".repeat(33) });
});

// "Import a list" shows a list before it saves it (the app's preview, 19 December): reading saves nothing, and saving
// looks at the library once more.
describe("showing a list first", () => {
  const lib = cloudLibrary(user);

  it("reads without saving, and says what's left out", async () => {
    db.reset([row("Cat", "Gato")]);
    const plan = await planImport(csv("cat,gato\ndog,perro\nsun,\nmoon,luna"), lib);
    if (!plan.ok) throw new Error(plan.error);
    expect(plan.picked.pairs).toEqual([
      { word1: "Dog", word2: "Perro" },
      { word1: "Moon", word2: "Luna" },
    ]);
    expect(notesOf(plan.picked)).toEqual(["Duplicates skipped: 1.", "Incomplete rows skipped: 1."]);
    expect(inserts()).toHaveLength(0);
  });

  it("takes a pasted list with tabs, commas or semicolons between the two words", async () => {
    for (const between of ["\t", ",", ";"]) {
      const plan = await planImport(pastedFile(`water${between}das Wasser\nbread${between}das Brot\n`), lib);
      expect(plan.ok && plan.picked.pairs, JSON.stringify(between)).toEqual([
        { word1: "Water", word2: "Das Wasser" },
        { word1: "Bread", word2: "Das Brot" },
      ]);
    }
  });

  it("keeps accents and other alphabets of a pasted list", async () => {
    const plan = await planImport(pastedFile("tree\tárbol\ncat\tкіт\nbook\t本"), lib);
    expect(plan.ok && plan.picked.pairs.map((pair) => pair.word2)).toEqual(["Árbol", "Кіт", "本"]);
  });

  it("gives the same reasons as before when there's nothing to show", async () => {
    expect(await planImport(pastedFile("just one column"), lib)).toEqual({
      ok: false,
      error: "No valid word pairs found in file. Make sure each row has a word and its translation.",
    });
    expect(await planImport(pastedFile("a,b,c"), lib)).toMatchObject({ ok: false, error: expect.stringContaining("more than 2 columns") });
  });

  it("saves what was shown, in its order", async () => {
    const plan = await planImport(csv("cat,gato\ndog,perro"), lib);
    if (!plan.ok) throw new Error(plan.error);
    const result = await saveImport(plan.picked, lib);
    expect(result).toMatchObject({ success: true, successMessage: "Success! Imported 2 pairs." });
    expect(listed()).toEqual(["Cat", "Dog"]);
  });

  it("skips a pair that got into the library since it was shown", async () => {
    const plan = await planImport(csv("cat,gato\ndog,perro"), lib);
    if (!plan.ok) throw new Error(plan.error);
    db.reset([row("cat", "gato")]); // added in another tab meanwhile
    const result = await saveImport(plan.picked, lib);
    expect(result).toMatchObject({ success: true, successMessage: "Success! Imported 1 pair. Duplicates skipped: 1." });
    expect(inserts()[0].map((r) => r.word1)).toEqual(["Dog"]);
  });

  it("never fills the library beyond its limit, even if it filled up since", async () => {
    const plan = await planImport(csv("cat,gato\ndog,perro"), lib);
    if (!plan.ok) throw new Error(plan.error);
    db.reset(Array.from({ length: 19_999 }, (_, i) => row(`w${i}`, `v${i}`)));
    const result = await saveImport(plan.picked, lib);
    expect(result).toMatchObject({ success: true, insertedPairs: [expect.objectContaining({ word1: "Cat" })] });
    expect(inserts()[0]).toHaveLength(1);
    db.reset(Array.from({ length: 20_000 }, (_, i) => row(`w${i}`, `v${i}`)));
    expect(await saveImport(plan.picked, lib)).toEqual({
      success: false,
      error: "Your library is full. Importing can fill it up to 20,000 pairs.",
    });
  });
});
