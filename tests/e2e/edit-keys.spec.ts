import { expect, test, type Page } from "@playwright/test";

import { cleanupE2EData, E2E_PREFIX, testAccountClient } from "./helpers";

// The Word Editor as it's used on a computer: errors that don't move the page, undoing, and the keyboard.
const card = (page: Page, word: string) =>
  page.locator("main [data-card]").filter({ has: page.locator(`input[value="${word}"]`) });
const highlighted = (page: Page) => page.locator("[data-current]");
const run = Date.now().toString(36).slice(-5);
const [A, B, C, D] = ["a", "b", "c", "d"].map((n) => `${E2E_PREFIX}${run}${n}`);
const TAG = `${E2E_PREFIX}${run}`;

async function seed() {
  const { supabase, userId } = await testAccountClient();
  await cleanupE2EData(supabase);
  const { data: tag } = await supabase.from("tags").insert({ name: TAG, user_id: userId }).select().single();
  const at = Date.now();
  const rows = [A, B, C, D].map((word1, i) => ({
    word1,
    word2: "uno",
    user_id: userId,
    tag_ids: i < 2 ? [tag!.id] : [],
    category: "kept",
    created_at: new Date(at - i * 1000).toISOString(),
  }));
  const { error } = await supabase.from("word-pairs").insert(rows);
  if (error) throw error;
  return supabase;
}

test.beforeEach(async ({ page }) => {
  await seed();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/edit");
  await expect(card(page, A)).toBeVisible();
});

test.afterAll(async () => {
  const { supabase } = await testAccountClient();
  await cleanupE2EData(supabase);
});

test("an error doesn't change a card's height, also while it's tried again", async ({ page }) => {
  const height = async (word: string) => (await card(page, word).boundingBox())!.height;
  const before = await height(A);
  await page.route("**/rest/v1/word-pairs**", (route) => (route.request().method() === "PATCH" ? route.abort() : route.continue()));
  await card(page, A).getByRole("textbox", { name: "Word 2" }).fill("dos");
  await page.keyboard.press("Enter");
  const again = card(page, A).getByRole("button", { name: "Try again" });
  await expect(again).toBeVisible();
  expect(await height(A)).toBe(before);

  await again.click();
  await expect(card(page, A).getByRole("status", { name: "Saving" })).toBeVisible();
  expect(await height(A)).toBe(before);
  await expect(again).toBeVisible();
  expect(await height(A)).toBe(before);

  await page.unroute("**/rest/v1/word-pairs**");
  await again.click();
  await expect(card(page, A).getByText("Not saved")).toHaveCount(0);

  await card(page, B).getByRole("textbox", { name: "Word 2" }).fill("");
  await page.keyboard.press("Enter");
  await expect(card(page, B).getByPlaceholder("Word 2 cannot be empty")).toBeVisible();
  expect(await height(B)).toBe(before);
});

test("a deleted pair and a deleted tag can be brought back exactly as they were", async ({ page }) => {
  const { supabase } = await testAccountClient();
  const pairs = async () => (await supabase.from("word-pairs").select("*").like("word1", `${E2E_PREFIX}${run}%`).order("word1")).data!;
  const tags = async () => (await supabase.from("tags").select("*").eq("name", TAG)).data!;
  const before = { pairs: await pairs(), tags: await tags() };

  await card(page, B).getByRole("button", { name: "Delete", exact: true }).click();
  await card(page, B).getByRole("button", { name: "Confirm delete" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page, B)).toBeVisible();
  await expect.poll(pairs).toEqual(before.pairs);

  await page.getByRole("tab", { name: "Tags" }).click();
  await expect(card(page, TAG)).toContainText("Used by 2 pairs");
  await card(page, TAG).getByRole("button", { name: "Delete", exact: true }).click();
  await card(page, TAG).getByRole("button", { name: "Confirm delete" }).click();
  await expect.poll(async () => (await pairs()).flatMap((pair) => pair.tag_ids)).toEqual([]);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(card(page, TAG)).toContainText("Used by 2 pairs");
  expect(await tags()).toEqual(before.tags);
  expect(await pairs()).toEqual(before.pairs);
});

test("the keyboard walks through the cards, edits, tags, deletes and undoes", async ({ page }) => {
  const hints = page.locator("[data-corner]");
  await page.keyboard.press("j");
  await expect(highlighted(page)).toHaveAttribute("aria-label", `${A}, uno`);
  await expect(hints).toContainText("Previous, next");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown"); // three columns: from B to the one under it
  await expect(highlighted(page)).not.toHaveAttribute("aria-label", new RegExp(run));
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("k");
  await page.keyboard.press("ArrowRight");
  await expect(highlighted(page)).toHaveAttribute("aria-label", `${B}, uno`);

  // Edit: Enter goes in, through the two words, and back to the card.
  await page.keyboard.press("Enter");
  await expect(card(page, B).getByRole("textbox", { name: "Word 1" })).toBeFocused();
  await expect(hints).toContainText("Undo typing");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("jkd"); // just letters in a field
  await page.keyboard.press("Enter");
  await expect(card(page, B)).toBeFocused();
  await expect(highlighted(page)).toHaveAttribute("aria-label", `${B}, jkd`);

  // Tags
  await page.keyboard.press("t");
  const box = card(page, B).getByRole("checkbox", { name: TAG });
  await expect(box).toBeFocused();
  await page.keyboard.press("Space");
  await expect(box).not.toBeChecked();
  await page.keyboard.press("Escape");
  await expect(card(page, B)).toBeFocused();

  // Delete: asks, Escape keeps it, Enter deletes it and goes on with the next one.
  await page.keyboard.press("d");
  await expect(card(page, B).getByRole("button", { name: "Confirm delete" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card(page, B).getByRole("button", { name: "Confirm delete" })).toHaveCount(0);
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await expect(card(page, B)).toHaveCount(0);
  await expect(highlighted(page)).toHaveAttribute("aria-label", `${C}, uno`);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(card(page, B)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(highlighted(page)).toHaveCount(0);
  await expect(hints).not.toContainText("Previous, next");
});

test("N adds, S searches, a Russian layout works too, and the mouse ends it", async ({ page }) => {
  await page.keyboard.press("s");
  await expect(page.locator("#search-input")).toBeFocused();
  await expect(page.locator("#search-input")).toHaveValue("");
  await page.keyboard.press("Escape");

  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "т", code: "KeyN", bubbles: true, cancelable: true })));
  await expect(page.locator('input[id^="word1-temp-"]')).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.locator('input[id^="word1-temp-"]')).toHaveCount(0);

  await page.keyboard.press("j");
  await expect(highlighted(page)).toHaveCount(1);
  await page.getByRole("heading", { name: "Word Editor" }).click();
  await expect(highlighted(page)).toHaveCount(0);

  await page.getByRole("tab", { name: "Tags" }).click();
  await page.keyboard.press("j");
  await expect(highlighted(page)).toHaveAttribute("aria-label", /.+/);
  await page.keyboard.press("n");
  await expect(page.locator('input[id^="tag-temp-"]')).toBeFocused();
  await page.keyboard.press("Escape");
});

test("a click outside a new card that's still empty cancels it, but not one on its own tags", async ({ page }) => {
  await page.goto("/edit");
  const drafts = page.locator('main input[id^="word1-temp-"]');
  await expect(page.locator('main input[id^="word1-"]').first()).toBeVisible();
  await page.keyboard.press("n");
  await expect(drafts).toBeFocused();
  await page.locator("main li[data-card]").first().getByRole("button", { name: /^Tags/ }).click();
  await page.waitForTimeout(300);
  await expect(drafts).toHaveCount(1);
  await page.getByRole("heading", { name: "Word Editor" }).click();
  await expect(drafts).toHaveCount(0);

  // The button does the same, and a click on another card arrives there.
  await page.getByRole("button", { name: "Add word pair" }).click();
  await expect(drafts).toBeFocused();
  const other = page.locator('main input[id^="word2-"]:not([id*="temp"])').first();
  await other.click();
  await expect(drafts).toHaveCount(0);
  await expect(other).toBeFocused();
});
