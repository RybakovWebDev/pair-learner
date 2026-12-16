import { expect, test, type Page } from "@playwright/test";

import { cleanupE2EData, E2E_PREFIX, testAccountClient } from "./helpers";

// A pair row is the list item that contains an input showing the given word.
const pairRow = (page: Page, word: string) =>
  page.locator("main li").filter({ has: page.locator(`input[id^="word1-"][value="${word}"]`) });

async function openEditor(page: Page) {
  await page.goto("/edit");
  await expect(page.getByRole("heading", { name: "Word Editor" })).toBeVisible();
  await expect(page.locator('input[id^="word1-"]').first()).toBeVisible();
}

// The list updates from local state before the save request finishes, so wait for the database before reloading;
// otherwise a reload can cancel the save (the test used to fail now and then on this).
async function savedPair(word: string) {
  const { supabase } = await testAccountClient();
  const { data } = await supabase.from("word-pairs").select("word2, tag_ids").eq("word1", word);
  return data?.[0] ?? null;
}

async function tagExists(name: string) {
  const { supabase } = await testAccountClient();
  const { data } = await supabase.from("tags").select("id").eq("name", name);
  return (data ?? []).length > 0;
}

test.afterAll(async () => {
  const { supabase } = await testAccountClient();
  await cleanupE2EData(supabase);
});

test("adds, edits, tags, finds and deletes a word pair", async ({ page }) => {
  const word = `${E2E_PREFIX}${Date.now()}`;
  const tagName = `${E2E_PREFIX}${String(Date.now()).slice(-8)}`; // tag names are limited to 15 characters
  await openEditor(page);

  // Add
  await page.getByRole("button", { name: "Add word pair" }).click();
  await page.locator('input[id^="word1-temp-"]').fill(word);
  await page.locator('input[id^="word2-temp-"]').fill("uno");
  await page.locator('input[id^="word2-temp-"]').press("Enter");
  await expect(pairRow(page, word)).toHaveCount(1);
  await expect.poll(async () => (await savedPair(word))?.word2).toBe("uno");
  await openEditor(page);
  await expect(pairRow(page, word)).toHaveCount(1);
  await expect(pairRow(page, word).locator('input[id^="word2-"]')).toHaveValue("uno");

  // Edit
  await pairRow(page, word).locator('input[id^="word2-"]').fill("dos");
  await pairRow(page, word).locator('input[id^="word2-"]').press("Enter");
  await expect.poll(async () => (await savedPair(word))?.word2).toBe("dos");
  await openEditor(page);
  await expect(pairRow(page, word).locator('input[id^="word2-"]')).toHaveValue("dos");

  // Create a tag
  await page.getByRole("tab", { name: "Tags" }).click();
  await page.getByRole("button", { name: "Add tag" }).click();
  await page.locator('input[id^="tag-temp-"]').fill(tagName);
  await page.locator('input[id^="tag-temp-"]').press("Enter");
  await expect(page.locator("main input").and(page.locator(`[value="${tagName}"]`))).toHaveCount(1);
  await expect.poll(() => tagExists(tagName)).toBe(true);

  // Tag the pair
  await openEditor(page);
  const row = pairRow(page, word);
  await row.getByRole("button", { name: "Tags: none" }).click();
  await row.getByRole("checkbox", { name: tagName }).check();
  await expect(row.getByRole("checkbox", { name: tagName })).toBeChecked();
  await expect.poll(async () => (await savedPair(word))?.tag_ids?.length).toBe(1);

  // Search finds the pair by its tag name
  await openEditor(page);
  await page.locator("#search-input").fill(tagName);
  await expect(page.locator('input[id^="word1-"]')).toHaveCount(1);
  await expect(pairRow(page, word)).toHaveCount(1);
  await page.locator("#search-input").fill("");
  await expect(page.locator('input[id^="word1-"]').nth(1)).toBeVisible();

  // Delete the pair
  await pairRow(page, word).getByRole("button", { name: "Delete", exact: true }).click();
  await pairRow(page, word).getByRole("button", { name: "Confirm delete" }).click();
  await expect(pairRow(page, word)).toHaveCount(0);
  await openEditor(page);
  await expect(pairRow(page, word)).toHaveCount(0);

  // Delete the tag
  await page.getByRole("tab", { name: "Tags" }).click();
  const tagRow = page.locator("main li").filter({ has: page.locator(`input[value="${tagName}"]`) });
  await tagRow.getByRole("button", { name: "Delete", exact: true }).click();
  await tagRow.getByRole("button", { name: "Confirm delete" }).click();
  await expect(tagRow).toHaveCount(0);
});

test("cancelling a new pair leaves nothing behind", async ({ page }) => {
  const word = `${E2E_PREFIX}cancel-${Date.now()}`;
  await openEditor(page);
  await page.getByRole("button", { name: "Add word pair" }).click();
  await page.locator('input[id^="word1-temp-"]').fill(word);
  await page.locator('input[id^="word1-temp-"]').press("Escape");
  await expect(pairRow(page, word)).toHaveCount(0);
  await openEditor(page);
  await expect(pairRow(page, word)).toHaveCount(0);
});

test("while selecting, the Delete and Cancel buttons stay in view", async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 700 }, { width: 390, height: 700 }]) {
    await page.setViewportSize(viewport);
    await openEditor(page);
    await page.getByRole("button", { name: "Select multiple" }).click();
    await page.locator('input[id^="word1-"]').last().scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 3000);
    await page.waitForTimeout(300);
    const cancel = page.getByRole("button", { name: "Cancel selection" });
    await expect(cancel).toBeInViewport({ ratio: 1 });
    await cancel.click(); // nothing lies over it
    await expect(page.getByRole("button", { name: "Select multiple" })).toBeAttached();
  }
});

test("imports word pairs from a CSV file", async ({ page }) => {
  await openEditor(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: "e2e-import.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`${E2E_PREFIX}import-a,uno\n${E2E_PREFIX}import-b,dos\n`),
  });
  await expect(page.getByText("Success! Imported 2 pairs.")).toBeVisible();
  // Imports capitalize the first letter.
  await expect(pairRow(page, "E2e-import-a")).toHaveCount(1);
  await openEditor(page);
  await expect(pairRow(page, "E2e-import-b")).toHaveCount(1);
});

// Added 2026-12-11: while the list loads, the search and buttons show (disabled) and skeleton rows the size of a word
// pair hold the list's place, so the real rows replace them without moving anything.
test("while the list loads, the controls show disabled and skeleton rows hold its place", async ({ page }) => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await page.route("**/rest/v1/word-pairs**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await page.goto("/edit");
    const skeleton = page.getByRole("status", { name: "Loading word pairs" });
    await expect(skeleton).toBeVisible();
    await expect(page.locator("#search-input")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Add word pair" })).toBeDisabled();
    const height = (el: Element) => el.getBoundingClientRect().height;
    const skeletonRow = await skeleton.locator("li").first().evaluate(height);

    await expect(page.locator('input[id^="word1-"]').first()).toBeVisible();
    await expect(skeleton).toHaveCount(0);
    await expect(page.locator("#search-input")).toBeEnabled();
    const realRow = await page.locator("main li").filter({ has: page.locator('input[id^="word1-"]') }).first().evaluate(height);
    expect(Math.abs(realRow - skeletonRow), `${viewport.width}px: real ${realRow} vs skeleton ${skeletonRow}`).toBeLessThanOrEqual(1);
    await page.unroute("**/rest/v1/word-pairs**");
  }
});
