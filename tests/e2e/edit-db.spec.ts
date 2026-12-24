import { randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import * as XLSX from "xlsx";

import { cleanupE2EData, E2E_PREFIX, importList, testAccountClient } from "./helpers";

// Word Editor database tests: each one drives /edit like a user, then checks the rows Supabase actually holds.
// They pin the current behaviour so the Word Editor can be refactored safely. Intended changes that haven't landed yet
// are marked `test.fail`.

type PairRow = {
  id: string;
  created_at: string;
  user_id: string;
  word1: string;
  word2: string;
  tag_ids: string[] | null;
  category: string | null;
};
type TagRow = { id: string; created_at: string; user_id: string; name: string };

let supabase: SupabaseClient;
let userId: string;

// A short id per run keeps this run's words and tag names apart from anything else on the account.
const run = Date.now().toString(36).slice(-6);
let counter = 0;
const uid = (label: string) => `${E2E_PREFIX}${run}${label}${++counter}`;

test.beforeAll(async () => {
  ({ supabase, userId } = await testAccountClient());
});

test.afterEach(async () => {
  await cleanupE2EData(supabase);
});

// ---- Database helpers ----

async function seedPairs(rows: Partial<PairRow>[]): Promise<PairRow[]> {
  const { data, error } = await supabase
    .from("word-pairs")
    .insert(rows.map((r) => ({ word2: "uno", tag_ids: [], user_id: userId, ...r })))
    .select();
  if (error) throw error;
  return data;
}

async function seedTag(name: string): Promise<TagRow> {
  const { data, error } = await supabase.from("tags").insert({ name, user_id: userId }).select().single();
  if (error) throw error;
  return data;
}

async function pairById(id: string): Promise<PairRow | null> {
  const { data, error } = await supabase.from("word-pairs").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

async function pairsWhere(column: "word1" | "word2", value: string): Promise<PairRow[]> {
  const { data, error } = await supabase.from("word-pairs").select("*").eq(column, value);
  if (error) throw error;
  return data;
}

async function tagsNamed(name: string, { ignoreCase = false } = {}): Promise<TagRow[]> {
  const query = supabase.from("tags").select("*");
  const { data, error } = await (ignoreCase ? query.ilike("name", name) : query.eq("name", name));
  if (error) throw error;
  return data;
}

async function countPairsLike(pattern: string) {
  const { count, error } = await supabase
    .from("word-pairs")
    .select("*", { count: "exact", head: true })
    .ilike("word1", pattern);
  if (error) throw error;
  return count;
}

// ---- Page helpers ----

async function openEditor(page: Page) {
  await page.goto("/edit");
  await expect(page.getByRole("heading", { name: "Word Editor" })).toBeVisible();
  await expect(page.locator('input[id^="word1-"]').first()).toBeVisible();
}

// Loaded pair rows use the DB id in their input ids (`word1-<id>`), so rows can be found by id even while editing.
const pairRow = (page: Page, id: string) => page.locator("main li").filter({ has: page.locator(`[id="word1-${id}"]`) });
const word1Inputs = (page: Page) => page.locator('main input[id^="word1-"]');
const shownPairIds = async (page: Page) =>
  (await word1Inputs(page).evaluateAll((els) => els.map((e) => e.id))).map((id) => id.replace(/^word1-/, ""));

async function openTags(page: Page) {
  await page.getByRole("tab", { name: "Tags" }).click();
  await expect(page.getByRole("button", { name: "Add tag" })).toBeEnabled();
}
const tagRow = (page: Page, name: string) =>
  page.locator("main li").filter({ has: page.locator(`input[value="${name}"]`) });
const tagInput = (page: Page, id: string) => page.locator(`[id="tag-${id}"]`);
// A new tag's card is at the top until it's saved and the page is loaded again.
const newTagInput = (page: Page) => page.locator('input[id^="tag-temp-"]');

// Search is debounced, so wait for its pairs request; until then the list still shows the unfiltered page.
async function search(page: Page, query: string) {
  const response = page.waitForResponse((r) => r.url().includes("/word-pairs?") && r.url().includes("or="));
  await page.locator("#search-input").fill(query);
  await response;
}

// Gives a write the app might wrongly make time to land before checking that nothing changed.
const settle = (page: Page) => page.waitForTimeout(1500);

// =====================================================================================================================

test.describe("pairs", () => {
  test("adding a pair writes one row with trimmed words, the user id and no tags", async ({ page }) => {
    const word = uid("add");
    await openEditor(page);
    await page.getByRole("button", { name: "Add word pair" }).click();
    await page.locator('input[id^="word1-temp-"]').fill(`${word}   `);
    await page.locator('input[id^="word2-temp-"]').fill("  uno  ");
    await page.locator('input[id^="word2-temp-"]').press("Enter");

    await expect.poll(() => pairsWhere("word1", word)).toHaveLength(1);
    const [row] = await pairsWhere("word1", word);
    expect(row).toMatchObject({ word1: word, word2: "uno", user_id: userId, tag_ids: [], category: null });
  });

  test("an empty word shows an error and writes nothing", async ({ page }) => {
    const [pair] = await seedPairs([{ word1: uid("empty"), word2: "uno" }]);
    await openEditor(page);
    const row = pairRow(page, pair.id);
    await row.locator('input[id^="word2-"]').fill("   ");
    await row.locator('input[id^="word2-"]').blur();

    await expect(row.getByText("Word 2 cannot be empty")).toBeVisible();
    await settle(page);
    expect(await pairById(pair.id)).toEqual(pair);
  });

  test("editing both words updates only those columns", async ({ page }) => {
    const [pair] = await seedPairs([{ word1: uid("edit"), word2: "uno" }]);
    await openEditor(page);
    const row = pairRow(page, pair.id);
    await row.locator('input[id^="word1-"]').fill(`${pair.word1}x`);
    await row.locator('input[id^="word2-"]').fill("dos");
    await page.getByRole("heading", { name: "Word Editor" }).click(); // a click anywhere else saves

    await expect.poll(async () => (await pairById(pair.id))?.word2).toBe("dos");
    expect(await pairById(pair.id)).toEqual({ ...pair, word1: `${pair.word1}x`, word2: "dos" });
  });

  test("Escape leaves the row unchanged", async ({ page }) => {
    const [pair] = await seedPairs([{ word1: uid("cancel"), word2: "uno" }]);
    await openEditor(page);
    const input = pairRow(page, pair.id).locator('input[id^="word2-"]');
    await input.fill("changed");
    await input.press("Escape");
    await expect(input).toHaveValue("uno");
    await settle(page);
    expect(await pairById(pair.id)).toEqual(pair);
  });

  test("going straight from one pair to the next saves both", async ({ page }) => {
    const [a, b] = await seedPairs([{ word1: uid("a") }, { word1: uid("b") }]);
    await openEditor(page);
    await pairRow(page, a.id).locator('input[id^="word2-"]').fill("dos");
    await pairRow(page, b.id).locator('input[id^="word2-"]').fill("tres");
    await page.keyboard.press("Enter");
    await expect.poll(async () => [(await pairById(a.id))?.word2, (await pairById(b.id))?.word2]).toEqual(["dos", "tres"]);
  });

  test("deleting a pair removes its row", async ({ page }) => {
    const [pair, other] = await seedPairs([{ word1: uid("del") }, { word1: uid("keep") }]);
    await openEditor(page);
    const row = pairRow(page, pair.id);
    await row.getByRole("button", { name: /^Delete/ }).click();
    await row.getByRole("button", { name: "Confirm delete" }).click();

    await expect.poll(() => pairById(pair.id)).toBeNull();
    expect(await pairById(other.id)).toEqual(other);
  });

  test("taking away a new pair (Delete, Escape, Enter while empty, switching to Tags) leaves the numbers right", async ({
    page,
  }) => {
    const [first] = await seedPairs([{ word1: uid("num") }]);
    await openEditor(page);
    const numberOf = (id: string) => pairRow(page, id).locator('[class*="number"]').innerText();
    const before = await numberOf(first.id);
    const newRow = page.locator("main li").filter({ has: page.locator('input[id^="word1-temp-"]') });

    const removals: [string, () => Promise<void>][] = [
      ["delete", async () => { await newRow.getByRole("button", { name: "Delete", exact: true }).click(); }],
      ["escape", async () => { await page.locator('input[id^="word1-temp-"]').press("Escape"); }],
      ["enter", async () => { await page.locator('input[id^="word2-temp-"]').press("Enter"); }],
      ["tags", async () => {
        await page.locator('input[id^="word1-temp-"]').fill("half a pair");
        await page.getByRole("tab", { name: "Tags" }).click();
        await page.getByRole("tab", { name: "Words" }).click();
      }],
    ];
    for (const [how, remove] of removals) {
      await page.getByRole("button", { name: "Add word pair" }).click();
      await expect(newRow).toHaveCount(1);
      await expect(page.locator('input[id^="word1-temp-"]')).toBeFocused();
      await remove();
      await expect(newRow, how).toHaveCount(0);
      expect(await numberOf(first.id), how).toBe(before);
    }
  });

  test("bulk delete removes exactly the selected rows, and cancelling the dialog removes none", async ({ page }) => {
    const [a, b, c] = await seedPairs([{ word1: uid("bulk") }, { word1: uid("bulk") }, { word1: uid("bulk") }]);
    await openEditor(page);
    await page.getByRole("button", { name: "Select multiple" }).click();
    await pairRow(page, a.id).click(); // anywhere on the card
    await pairRow(page, b.id).getByRole("button", { name: `Select ${b.word1}` }).click();

    await page.getByRole("button", { name: "Delete 2 selected" }).click();
    await expect(page.getByRole("heading", { name: "Delete 2 word pairs?" })).toBeVisible();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
    await settle(page);
    expect(await pairById(a.id)).not.toBeNull();
    expect(await pairById(b.id)).not.toBeNull();

    await page.getByRole("button", { name: "Delete 2 selected" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect.poll(async () => [await pairById(a.id), await pairById(b.id)]).toEqual([null, null]);
    expect(await pairById(c.id)).toEqual(c);
  });
});

test.describe("35-character word limit", () => {
  test("the inputs stop at 35 characters, so typing 36 saves 35", async ({ page }) => {
    const [pair] = await seedPairs([{ word1: uid("long"), word2: "uno" }]);
    await openEditor(page);
    const row = pairRow(page, pair.id);
    const input = row.locator('input[id^="word2-"]');
    await input.fill("");
    await input.pressSequentially("a".repeat(36));
    await expect(input).toHaveValue("a".repeat(35));
    await input.press("Enter");

    await expect.poll(async () => (await pairById(pair.id))?.word2).toBe("a".repeat(35));
  });

  test("the database rejects a 36-character word", async () => {
    const word1 = uid("db36").padEnd(36, "x");
    const { error } = await supabase.from("word-pairs").insert({ word1, word2: "uno", user_id: userId, tag_ids: [] });
    expect(error?.code).toBe("23514"); // check_violation
    expect(error?.message).toContain("word1_length_check");
    expect(await pairsWhere("word1", word1)).toHaveLength(0);
  });
});

test.describe("tags", () => {
  test("creating a tag writes a row with the name and user id", async ({ page }) => {
    const name = uid("t");
    await openEditor(page);
    await openTags(page);
    await page.getByRole("button", { name: "Add tag" }).click();
    await newTagInput(page).fill(name);
    await newTagInput(page).press("Enter");

    await expect.poll(() => tagsNamed(name)).toHaveLength(1);
    expect((await tagsNamed(name))[0]).toMatchObject({ name, user_id: userId });
  });

  test("renaming a tag updates the same row", async ({ page }) => {
    const tag = await seedTag(uid("t"));
    await openEditor(page);
    await openTags(page);
    await tagInput(page, tag.id).fill(`${tag.name}r`);
    await tagInput(page, tag.id).press("Enter");

    await expect.poll(() => tagsNamed(`${tag.name}r`)).toEqual([{ ...tag, name: `${tag.name}r` }]);
  });

  test("a duplicate name (any letter case) shows an error and writes nothing", async ({ page }) => {
    const tag = await seedTag(uid("t"));
    await openEditor(page);
    await openTags(page);
    await page.getByRole("button", { name: "Add tag" }).click();
    await newTagInput(page).fill(tag.name.toUpperCase());
    await newTagInput(page).press("Enter");

    await expect(page.getByText("A tag with this name already exists.")).toBeVisible();
    await settle(page);
    expect(await tagsNamed(tag.name, { ignoreCase: true })).toEqual([tag]);
  });

  test("an emptied name shows an error and writes nothing; a new tag without a name goes away", async ({ page }) => {
    const tag = await seedTag(uid("t"));
    const count = async () => (await supabase.from("tags").select("*", { count: "exact", head: true })).count;
    const before = await count();
    await openEditor(page);
    await openTags(page);
    await tagInput(page, tag.id).fill("   ");
    await tagInput(page, tag.id).press("Enter");
    await expect(page.getByText("Tag name cannot be empty.")).toBeVisible();
    await page.getByRole("button", { name: "Add tag" }).click();
    await newTagInput(page).press("Enter");
    await expect(newTagInput(page)).toHaveCount(0);

    await settle(page);
    expect(await count()).toBe(before);
    expect(await tagsNamed(tag.name)).toEqual([tag]);
  });

  test("the name input stops at 15 characters", async ({ page }) => {
    const name = uid("t").padEnd(15, "x");
    await openEditor(page);
    await openTags(page);
    await page.getByRole("button", { name: "Add tag" }).click();
    await newTagInput(page).pressSequentially(`${name}y`);
    await expect(newTagInput(page)).toHaveValue(name);
    await newTagInput(page).press("Enter");

    await expect.poll(() => tagsNamed(name)).toHaveLength(1);
  });

  // Changed 2026-12-07: names were saved untrimmed, so "Verbs" and "Verbs " could both exist.
  test("names are saved trimmed, when created and when renamed", async ({ page }) => {
    const name = uid("t");
    const existing = await seedTag(`${uid("t")} `);
    await openEditor(page);
    await openTags(page);
    await page.getByRole("button", { name: "Add tag" }).click();
    await newTagInput(page).fill(`${name}  `);
    await newTagInput(page).press("Enter");
    await expect.poll(() => tagsNamed(name)).toHaveLength(1);

    // The new name with its spaces stays within the 15-character limit, so nothing is cut off before saving.
    const renamed = `${E2E_PREFIX}${run}r`;
    await tagInput(page, existing.id).fill(` ${renamed} `);
    await tagInput(page, existing.id).press("Enter");
    await expect.poll(async () => (await supabase.from("tags").select("name").eq("id", existing.id).single()).data?.name).toBe(
      renamed,
    );
  });

  test("a name that matches an existing tag except for spaces is a duplicate", async ({ page }) => {
    const tag = await seedTag(uid("t"));
    await openEditor(page);
    await openTags(page);
    await page.getByRole("button", { name: "Add tag" }).click();
    await newTagInput(page).fill(` ${tag.name} `);
    await newTagInput(page).press("Enter");

    await expect(page.getByText("A tag with this name already exists.")).toBeVisible();
    await settle(page);
    expect(await tagsNamed(tag.name, { ignoreCase: true })).toEqual([tag]);
  });

  test("assigning and unassigning a tag updates the pair's tag_ids", async ({ page }) => {
    const tag = await seedTag(uid("t"));
    const [pair] = await seedPairs([{ word1: uid("tagged") }]);
    await openEditor(page);
    const row = pairRow(page, pair.id);

    await row.getByRole("button", { name: "Tags: none" }).click();
    await row.getByRole("checkbox", { name: tag.name }).check();
    await expect.poll(async () => (await pairById(pair.id))?.tag_ids).toEqual([tag.id]); // at once, with the list open
    expect(await pairById(pair.id)).toEqual({ ...pair, tag_ids: [tag.id] });

    await page.keyboard.press("Escape");
    await row.getByRole("button", { name: `Tags: ${tag.name}` }).click();
    await expect(row.getByRole("checkbox", { name: tag.name })).toBeChecked();
    await row.getByRole("checkbox", { name: tag.name }).uncheck();
    await expect.poll(async () => (await pairById(pair.id))?.tag_ids).toEqual([]);
  });
});

test.describe("deleting a tag", () => {
  const collectConsoleErrors = (page: Page) => {
    const errors: string[] = [];
    page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
    return errors;
  };

  async function deleteTagInEditor(page: Page, name: string) {
    await openTags(page);
    await tagRow(page, name).getByRole("button", { name: /^Delete/ }).click();
    await tagRow(page, name).getByRole("button", { name: "Confirm delete" }).click();
    await expect.poll(() => tagsNamed(name)).toHaveLength(0);
  }

  // One tagged pair is new (on the first page), one is old (beyond the 30 loaded pairs), with 30 untagged pairs between.
  test("removes the tag's id from every pair, loaded or not, and keeps their other tags", async ({ page }) => {
    const [tag, otherTag] = [await seedTag(uid("t")), await seedTag(uid("t"))];
    const [oldPair] = await seedPairs([{ word1: uid("old"), tag_ids: [tag.id], created_at: "2001-01-01T00:00:00Z" }]);
    await seedPairs(Array.from({ length: 30 }, () => ({ word1: uid("fill") })));
    const [newPair, otherPair] = await seedPairs([
      { word1: uid("new"), tag_ids: [tag.id, otherTag.id] },
      { word1: uid("other"), tag_ids: [otherTag.id] },
    ]);
    const consoleErrors = collectConsoleErrors(page);

    await openEditor(page);
    await expect(pairRow(page, newPair.id)).toHaveCount(1);
    await expect(pairRow(page, oldPair.id)).toHaveCount(0);
    await deleteTagInEditor(page, tag.name);

    await expect.poll(async () => (await pairById(oldPair.id))?.tag_ids).toEqual([]);
    await expect.poll(async () => (await pairById(newPair.id))?.tag_ids).toEqual([otherTag.id]);
    expect(await pairById(otherPair.id)).toEqual(otherPair);
    expect(await pairById(newPair.id)).toEqual({ ...newPair, tag_ids: [otherTag.id] });
    expect(await tagsNamed(otherTag.name)).toEqual([otherTag]);
    expect(consoleErrors.join("\n")).not.toContain("Error updating pairs after tag deletion");
  });

  // A pair added in this session keeps a "temp-" id on the page; the old cleanup choked on it.
  test("also cleans a pair added and tagged in the same session", async ({ page }) => {
    const tag = await seedTag(uid("t"));
    const word = uid("fresh");
    const consoleErrors = collectConsoleErrors(page);

    await openEditor(page);
    await page.getByRole("button", { name: "Add word pair" }).click();
    await page.locator('input[id^="word1-temp-"]').fill(word);
    await page.locator('input[id^="word2-temp-"]').fill("uno");
    const newRow = page.locator("main li").filter({ has: page.locator('input[id^="word1-temp-"]') });
    await newRow.getByRole("button", { name: "Tags: none" }).click();
    await newRow.getByRole("checkbox", { name: tag.name }).check();
    await expect.poll(async () => (await pairsWhere("word1", word))[0]?.tag_ids).toEqual([tag.id]);

    await deleteTagInEditor(page, tag.name);
    await expect.poll(async () => (await pairsWhere("word1", word))[0]?.tag_ids).toEqual([]);
    expect(consoleErrors.join("\n")).not.toContain("Error updating pairs after tag deletion");
  });
});

test.describe("paging", () => {
  async function loadAllPages(page: Page) {
    const loadMore = page.getByRole("button", { name: "Load more pairs" });
    for (let pageCount = 1; await loadMore.isVisible(); pageCount++) {
      await expect(word1Inputs(page)).toHaveCount(pageCount * 30);
      await loadMore.click();
      await expect(word1Inputs(page)).not.toHaveCount(pageCount * 30);
    }
  }

  async function allPairsNewestFirst() {
    const { data, error } = await supabase.from("word-pairs").select("id, created_at");
    if (error) throw error;
    return data;
  }

  async function expectEveryPairOnceNewestFirst(page: Page) {
    const shown = await shownPairIds(page);
    const all = await allPairsNewestFirst();
    expect(new Set(shown).size, "no pair shown twice").toBe(shown.length);
    expect([...shown].sort(), "every pair shown").toEqual(all.map((p) => p.id).sort());
    const createdAt = new Map(all.map((p) => [p.id, Date.parse(p.created_at)]));
    const times = shown.map((id) => createdAt.get(id)!);
    expect(times, "newest first").toEqual([...times].sort((x, y) => y - x));
  }

  // Clicks "Load more" until it's gone, waiting for each request (a page can add fewer than 30 rows).
  async function loadEveryPage(page: Page) {
    const loadMore = page.getByRole("button", { name: "Load more pairs" });
    while (await loadMore.isVisible()) {
      const response = page.waitForResponse((r) => r.url().includes("/rest/v1/word-pairs") && r.request().method() === "GET");
      await loadMore.click();
      await response;
      await page.waitForTimeout(300);
    }
  }

  // A pair added in this session shows under its `temp-` key, so it's counted by its saved row.
  async function expectEveryPairOnce(page: Page) {
    const shown = await shownPairIds(page);
    expect(new Set(shown).size, "no pair shown twice").toBe(shown.length);
    const added = shown.filter((key) => key.startsWith("temp-"));
    const loaded = shown.filter((key) => !key.startsWith("temp-"));
    const all = (await allPairsNewestFirst()).map((p) => p.id);
    expect(loaded.every((id) => all.includes(id)), "every shown pair exists").toBe(true);
    expect(loaded.length + added.length, "every pair shown").toBe(all.length);
  }

  // An hour in the past, so the server's clock can't make a pair added in the test look older than these.
  const seedOlderPairs = (count: number) =>
    seedPairs(
      Array.from({ length: count }, (_, i) => ({
        word1: uid("old"),
        created_at: new Date(Date.now() - 3_600_000 - i * 1000).toISOString(),
      })),
    );

  // Changed 2026-12-07: "Load more" asked for rows by position, so adding a pair repeated one, deleting skipped one,
  // and an import of N pairs repeated N.
  test("Load more after adding a pair shows every pair once", async ({ page }) => {
    await seedOlderPairs(40);
    const word = uid("added");
    await openEditor(page);
    await page.getByRole("button", { name: "Add word pair" }).click();
    await page.locator('input[id^="word1-temp-"]').fill(word);
    await page.locator('input[id^="word2-temp-"]').fill("uno");
    await page.locator('input[id^="word2-temp-"]').press("Enter");
    await expect.poll(async () => (await pairsWhere("word1", word)).length).toBe(1);
    await loadEveryPage(page);
    await expectEveryPairOnce(page);
  });

  test("Load more after deleting a pair shows every pair once", async ({ page }) => {
    const [newest] = await seedOlderPairs(40);
    await openEditor(page);
    const row = pairRow(page, newest.id);
    await row.getByRole("button", { name: /^Delete/ }).click();
    await row.getByRole("button", { name: "Confirm delete" }).click();
    await expect.poll(() => pairById(newest.id)).toBeNull();
    await loadEveryPage(page);
    await expectEveryPairOnce(page);
  });

  test("Load more after an import shows every pair once", async ({ page }) => {
    await seedOlderPairs(40);
    await openEditor(page);
    const csv = [1, 2, 3].map((i) => `${E2E_PREFIX}${run}imp${i},uno`).join("\n");
    await importList(page, { name: "e2e.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await expect(page.getByText("Success! Imported 3 pairs.")).toBeVisible();
    await loadEveryPage(page);
    await expectEveryPairOnce(page);
  });

  test("shows 30 pairs, then 30 more per click, newest first, with no duplicates or gaps", async ({ page }) => {
    const now = Date.now();
    const seeded = await seedPairs(
      Array.from({ length: 35 }, (_, i) => ({
        word1: uid("pg"),
        created_at: new Date(now - i * 1000).toISOString(),
      })),
    );
    await openEditor(page);
    await expect(word1Inputs(page)).toHaveCount(30);
    expect(await shownPairIds(page)).toEqual(seeded.slice(0, 30).map((p) => p.id));

    await loadAllPages(page);
    await expectEveryPairOnceNewestFirst(page);
  });

  // An import inserts all its pairs in one statement, so they share one created_at. Ordering by created_at alone let
  // Postgres order the ties differently per `range` query, so pages overlapped and skipped pairs (fixed 2026-11-10 with
  // an `id` tie-breaker; before that, 65 tied pairs showed 73 rows with only 64 distinct).
  test("pairs that share a created_at (like one import) page without duplicates or gaps", async ({ page }) => {
    await seedPairs(Array.from({ length: 65 }, () => ({ word1: uid("same") })));
    await openEditor(page);
    await loadAllPages(page);
    await expectEveryPairOnceNewestFirst(page);
  });
});

test.describe("search", () => {
  test("finds pairs by part of either word, ignoring case", async ({ page }) => {
    const [apple, other] = await seedPairs([
      { word1: uid("apple"), word2: `manzana${run}` },
      { word1: uid("pear"), word2: "pera" },
    ]);
    await openEditor(page);

    await search(page, `${run}APP`);
    await expect(word1Inputs(page)).toHaveCount(1);
    expect(await shownPairIds(page)).toEqual([apple.id]);

    await search(page, `ZANA${run}`);
    await expect(pairRow(page, apple.id)).toHaveCount(1);
    await expect(word1Inputs(page)).toHaveCount(1);

    await search(page, `${run}pear`);
    await expect(pairRow(page, other.id)).toHaveCount(1);
    await expect(word1Inputs(page)).toHaveCount(1);
  });

  test("finds pairs by tag name", async ({ page }) => {
    const tag = await seedTag(uid("t"));
    const [tagged] = await seedPairs([{ word1: uid("x"), tag_ids: [tag.id] }, { word1: uid("y") }]);
    await openEditor(page);
    await search(page, tag.name.slice(E2E_PREFIX.length));
    await expect(pairRow(page, tagged.id)).toHaveCount(1);
    await expect(word1Inputs(page)).toHaveCount(1);
  });

  // All matching tag ids go into one `tag_ids.ov.{a,b}` filter ("has any of them"; it was `cs`, "has all", until 2026-11-10).
  test("when the query matches two tags, pairs with either tag are found", async ({ page }) => {
    const [tagA, tagB] = [await seedTag(`${E2E_PREFIX}${run}qa`), await seedTag(`${E2E_PREFIX}${run}qb`)];
    const [onlyA, onlyB, both] = await seedPairs([
      { word1: uid("onlya"), tag_ids: [tagA.id] },
      { word1: uid("onlyb"), tag_ids: [tagB.id] },
      { word1: uid("both"), tag_ids: [tagA.id, tagB.id] },
      { word1: uid("none") },
    ]);
    await openEditor(page);
    await search(page, `${run}q`);
    await expect(word1Inputs(page)).toHaveCount(3);
    expect((await shownPairIds(page)).sort()).toEqual([onlyA.id, onlyB.id, both.id].sort());
  });

  // The search text goes into a PostgREST `or` filter, where , ( ) " and \ have a meaning of their own.
  test("finds words containing commas, parentheses and quotes", async ({ page }) => {
    const [comma, parens, quote] = await seedPairs([
      { word1: uid("c"), word2: `to be, or ${run}` },
      { word1: uid("p"), word2: `pan (${run})` },
      { word1: uid("q"), word2: `say "${run}"` },
    ]);
    await openEditor(page);
    for (const [query, pair] of [
      [`be, or ${run}`, comma],
      [`(${run})`, parens],
      [`"${run}"`, quote],
    ] as const) {
      await search(page, query);
      await expect(word1Inputs(page)).toHaveCount(1);
      expect(await shownPairIds(page), query).toEqual([pair.id]);
    }
  });

  // In a search of the account, % and _ stood for "anything" and "any character", and \ for nothing (2026-12-19): "_"
  // found every pair. They're plain text now, as in "Local only". Supabase itself turns * into "anything", which can't be
  // escaped, so * stands for any one character.
  test("finds %, _, \\ and * as they are, in words and in tag names", async ({ page }) => {
    const [tagLine, tagX] = [await seedTag(`${E2E_PREFIX}${run}t_g`), await seedTag(`${E2E_PREFIX}${run}txg`)];
    const [line, x, percent, fifty, slash, star, stars, tagged] = await seedPairs([
      { word1: uid("l"), word2: `${run}a_b` },
      { word1: uid("x"), word2: `${run}axb` },
      { word1: uid("p"), word2: `${run}50%` },
      { word1: uid("f"), word2: `${run}50x` },
      { word1: uid("s"), word2: `${run}b\\s` },
      { word1: uid("r"), word2: `${run}s*r` },
      { word1: uid("q"), word2: `${run}sqqr` },
      { word1: uid("t"), tag_ids: [tagLine.id] },
      { word1: uid("u"), tag_ids: [tagX.id] },
    ]);
    void x; void fifty; void stars;
    await openEditor(page);
    for (const [query, pair] of [
      [`${run}a_b`, line],
      [`${run}50%`, percent],
      [`${run}b\\`, slash],
      [`${run}s*r`, star],
      [`${run}t_g`, tagged],
    ] as const) {
      await search(page, query);
      await expect(word1Inputs(page), query).toHaveCount(1);
      expect(await shownPairIds(page), query).toEqual([pair.id]);
    }
  });

  test("a search with special characters and no matches shows the message and keeps the controls", async ({ page }) => {
    await openEditor(page);
    await search(page, `${run},(nomatch)`);
    await expect(page.getByText("No word pairs match your search.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Add word pair" })).toBeVisible();
  });

  // Changed 2026-12-07: clearing the search restored the list as first loaded, undoing on screen any pair added,
  // edited or deleted since.
  test("clearing the search keeps the pairs added, edited and deleted before it", async ({ page }) => {
    const [edited, deleted] = await seedPairs([{ word1: uid("edited"), word2: "uno" }, { word1: uid("deleted") }]);
    const added = uid("added");
    await openEditor(page);

    const editedRow = pairRow(page, edited.id);
    await editedRow.locator('input[id^="word2-"]').fill("dos");
    await editedRow.locator('input[id^="word2-"]').press("Enter");
    await expect.poll(async () => (await pairById(edited.id))?.word2).toBe("dos");

    const deletedRow = pairRow(page, deleted.id);
    await deletedRow.getByRole("button", { name: /^Delete/ }).click();
    await deletedRow.getByRole("button", { name: "Confirm delete" }).click();
    await expect.poll(() => pairById(deleted.id)).toBeNull();

    await page.getByRole("button", { name: "Add word pair" }).click();
    await page.locator('input[id^="word1-temp-"]').fill(added);
    await page.locator('input[id^="word2-temp-"]').fill("tres");
    await page.locator('input[id^="word2-temp-"]').press("Enter");
    await expect.poll(async () => (await pairsWhere("word1", added)).length).toBe(1);

    await search(page, `${run}nomatch`);
    await expect(page.getByText("No word pairs match your search.")).toBeVisible();
    await page.locator("#search-input").fill("");

    await expect(editedRow.locator('input[id^="word2-"]')).toHaveValue("dos");
    await expect(deletedRow).toHaveCount(0);
    await expect(page.locator(`main input[id^="word1-temp-"][value="${added}"]`)).toHaveCount(1);
  });

  // Changed 2026-12-07: search results stopped at the API's 2,000-row limit.
  test("finds every match, even past the API's 2,000-row limit", async ({ page }) => {
    test.setTimeout(180_000);
    await seedPairs(Array.from({ length: 2005 }, (_, i) => ({ word1: `${E2E_PREFIX}${run}bulk${i}` })));
    await openEditor(page);
    await search(page, `${run}bulk`);
    await expect(word1Inputs(page).first()).toHaveValue(new RegExp(`${run}bulk`), { timeout: 60_000 });
    // The cards are drawn as the list is scrolled to.
    await expect
      .poll(
        async () => {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          return word1Inputs(page).count();
        },
        { timeout: 90_000, intervals: [100] },
      )
      .toBe(2005);
    expect(new Set(await word1Inputs(page).evaluateAll((all) => all.map((el) => (el as HTMLInputElement).value))).size).toBe(2005);
  });

  test("no results shows a message, and clearing the search brings the first page back", async ({ page }) => {
    await openEditor(page);
    const firstPage = await shownPairIds(page);

    await search(page, `${run}nomatch`);
    await expect(page.getByText("No word pairs match your search.")).toBeVisible();
    await expect(word1Inputs(page)).toHaveCount(0);

    await page.locator("#search-input").fill("");
    await expect(word1Inputs(page)).toHaveCount(firstPage.length);
    expect(await shownPairIds(page)).toEqual(firstPage);
  });
});

test.describe("import", () => {
  async function importFile(page: Page, name: string, buffer: Buffer, mimeType = "text/csv") {
    // A sheet left open by an import that had nothing to add is closed first.
    const open = page.getByRole("dialog").getByRole("button", { name: "Close" }).first();
    if (await open.isVisible()) await open.click();
    await importList(page, { name, mimeType, buffer });
  }

  test("a CSV import writes one row per line: first value per cell, capitalized, cut to 35 characters", async ({
    page,
  }) => {
    const a = uid("csva");
    const b = uid("csvb");
    const long = uid("csvlong").padEnd(40, "z");
    const csv = [`${a},uno`, `  ${b}  ,"dos, tres"`, `${long},cuatro`].join("\n");
    await openEditor(page);
    await importFile(page, "e2e-import.csv", Buffer.from(csv));
    await expect(page.getByText("Success! Imported 3 pairs. Words shortened: 2.")).toBeVisible();

    const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
    expect(await pairsWhere("word1", cap(a))).toMatchObject([
      { word2: "Uno", user_id: userId, tag_ids: [], category: null },
    ]);
    expect(await pairsWhere("word1", cap(b))).toMatchObject([{ word2: "Dos" }]);
    expect(await pairsWhere("word1", cap(long).slice(0, 35))).toMatchObject([{ word2: "Cuatro" }]);
  });

  test("an XLSX import writes the rows", async ({ page }) => {
    const words = [uid("xa"), uid("xb")];
    const sheet = XLSX.utils.aoa_to_sheet(words.map((w, i) => [w, `palabra${i}`]));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Sheet1");
    const buffer = XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;

    await openEditor(page);
    await importFile(page, "e2e-import.xlsx", buffer, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    await expect(page.getByText("Success! Imported 2 pairs.")).toBeVisible();
    expect(await countPairsLike(`${E2E_PREFIX}${run}x%`)).toBe(2);
  });

  // Changed 2026-12-16: imports used to stop at 300 pairs without saying so.
  test("a long file imports completely, in its own order, and importing it again adds nothing", async ({ page }) => {
    const words = Array.from({ length: 1100 }, (_, i) => `E2e-${run}many${i}`);
    const buffer = Buffer.from(words.map((word) => `${word},uno`).join("\n"));
    await openEditor(page);
    await importFile(page, "e2e-import.csv", buffer);
    await expect(page.getByText("Success! Imported 1,100 pairs.")).toBeVisible({ timeout: 30_000 });
    await expect(word1Inputs(page).first()).toHaveValue(words[0]);
    await page.reload();
    await expect(word1Inputs(page).first()).toHaveValue(words[0]);
    expect(await word1Inputs(page).evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual(
      words.slice(0, 30),
    );

    await importFile(page, "e2e-import.csv", buffer);
    await expect(page.getByText("Nothing new to import", { exact: false })).toBeVisible({ timeout: 30_000 });
    expect(await countPairsLike(`${E2E_PREFIX}${run}many%`)).toBe(1100);
  });

  test("a file with a third column is rejected and writes nothing", async ({ page }) => {
    const csv = `${E2E_PREFIX}${run}three1,uno\n${E2E_PREFIX}${run}three2,dos,extra\n`;
    await openEditor(page);
    await importFile(page, "e2e-import.csv", Buffer.from(csv));
    await expect(page.getByText("File contains more than 2 columns.", { exact: false })).toBeVisible();
    await settle(page);
    expect(await countPairsLike(`${E2E_PREFIX}${run}three%`)).toBe(0);
  });

  test("a file over 2 MB is rejected and writes nothing", async ({ page }) => {
    const line = `${E2E_PREFIX}${run}big,${"x".repeat(30)}\n`;
    const csv = line.repeat(Math.ceil((2 * 1024 * 1024 + 1) / line.length));
    await openEditor(page);
    await importFile(page, "e2e-import.csv", Buffer.from(csv));
    await expect(page.getByText("File is too large. Maximum size is 2 MB.")).toBeVisible();
    await settle(page);
    expect(await countPairsLike(`${E2E_PREFIX}${run}big%`)).toBe(0);
  });
});

// Row-level security, checked without creating other users. If RLS were broken, the writes below would only touch
// this run's `e2e-` rows or ids that don't exist.
test.describe("changes made on another device", () => {
  const comeBack = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event("visibilitychange")));

  test("stay when the same pair is changed on a page that's behind, and show when it comes back to the front", async ({ page }) => {
    const [mine, theirs] = [await seedTag(uid("mine")), await seedTag(uid("theirs"))];
    const [pair] = await seedPairs([{ word1: uid("cat"), word2: "gato", tag_ids: null }]);
    await openEditor(page);
    const card = page.locator("li").filter({ has: page.locator(`input[id^="word1-"][value="${pair.word1}"]`) });
    await expect(card).toBeVisible();

    // The other device: this page doesn't know of it.
    const word1 = uid("kitty");
    await supabase.from("word-pairs").update({ word1, tag_ids: [theirs.id] }).eq("id", pair.id);
    await card.getByRole("button", { name: /^Tags:/ }).click();
    await card.getByRole("checkbox", { name: mine.name }).click();
    await expect.poll(async () => (await pairById(pair.id))?.tag_ids).toEqual([theirs.id, mine.id]);
    await page.keyboard.press("Escape");
    await card.locator('input[id^="word2-"]').fill("gatito");
    await card.locator('input[id^="word2-"]').press("Enter");
    await expect.poll(async () => (await pairById(pair.id))?.word2).toBe("gatito");
    expect(await pairById(pair.id)).toMatchObject({ word1, word2: "gatito", tag_ids: [theirs.id, mine.id] });

    const [added] = await seedPairs([{ word1: uid("new") }]);
    await comeBack(page);
    await expect(page.locator('input[id^="word1-"]').first()).toHaveValue(added.word1);
    await expect(page.locator('input[id^="word1-"]').nth(1)).toHaveValue(word1);
  });
});

test.describe("row-level security", () => {
  const anonClient = () =>
    createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });

  test("a logged-out client sees no rows and can't insert", async () => {
    const anon = anonClient();
    for (const table of ["word-pairs", "tags"]) {
      const { data, error } = await anon.from(table).select("id").limit(5);
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
    const word1 = uid("anon");
    const { error } = await anon.from("word-pairs").insert({ word1, word2: "uno", tag_ids: [] });
    expect(error?.code).toBe("42501");
    expect(await pairsWhere("word1", word1)).toHaveLength(0);
  });

  test("the test account sees only its own rows", async () => {
    for (const table of ["word-pairs", "tags"]) {
      const { data, error } = await supabase.from(table).select("user_id");
      expect(error).toBeNull();
      expect(new Set(data!.map((r) => r.user_id))).toEqual(new Set(data!.length ? [userId] : []));
    }
  });

  test("rows can't be created for, or handed over to, another user id", async () => {
    const otherUser = randomUUID();
    const word1 = uid("foreign");
    const insert = await supabase.from("word-pairs").insert({ word1, word2: "uno", tag_ids: [], user_id: otherUser });
    expect(insert.error?.code).toBe("42501");
    const tagInsert = await supabase.from("tags").insert({ name: uid("t"), user_id: otherUser });
    expect(tagInsert.error?.code).toBe("42501");

    const [pair] = await seedPairs([{ word1: uid("handover") }]);
    const pairUpdate = await supabase.from("word-pairs").update({ user_id: otherUser }).eq("id", pair.id);
    expect(pairUpdate.error?.code).toBe("42501");
    expect(await pairById(pair.id)).toEqual(pair);

    const tag = await seedTag(uid("t"));
    const tagUpdate = await supabase.from("tags").update({ user_id: otherUser }).eq("id", tag.id);
    expect(tagUpdate.error?.code).toBe("42501");
    expect(await tagsNamed(tag.name)).toEqual([tag]);
  });

  test("updating or deleting an id the account doesn't own changes nothing", async () => {
    const missing = randomUUID();
    for (const table of ["word-pairs", "tags"]) {
      const update = await supabase.from(table).update({ created_at: new Date().toISOString() }).eq("id", missing).select();
      expect(update.error).toBeNull();
      expect(update.data).toEqual([]);
      const del = await supabase.from(table).delete().eq("id", missing).select();
      expect(del.error).toBeNull();
      expect(del.data).toEqual([]);
    }
  });
});
