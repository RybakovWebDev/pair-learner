import { expect, test, type Page } from "@playwright/test";

import { testAccountClient } from "./helpers";

// Starter packs, Import a list and the first steps on an empty Learn, as in the app (19 December 2026; the rules are in
// the iOS repo's docs/starter-packs.md). Mostly in "Local only", where nothing leaves the browser; one test goes through
// the test account, and takes out again what it put in.

async function startLocal(page: Page, path = "/learn") {
  // Without the tour, which has tests of its own.
  await page.addInitScript(() => localStorage.setItem("pl-tour-seen", "true"));
  await page.goto("/");
  await page.getByRole("button", { name: "Start without an account" }).first().click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/learn$/);
  if (path !== "/learn") await page.goto(path);
}

const sheet = (page: Page) => page.getByRole("dialog");
const topic = (page: Page, name: string) => sheet(page).getByRole("checkbox", { name: new RegExp(`^${name}:`) });
const expand = (page: Page, name: string) => sheet(page).getByRole("button", { name: new RegExp(`^${name}`), expanded: false });
const entry = (page: Page, words: string) => sheet(page).locator("label", { hasText: words }).getByRole("checkbox");
const words = (page: Page) => page.locator("main input[id^='word1-']").evaluateAll((all) => all.map((el) => (el as HTMLInputElement).value));

/** Opens the packs from Learn's first steps and leaves only the given topic ticked. */
async function openPacksWith(page: Page, name: string) {
  await page.getByRole("button", { name: /Explore starter packs/ }).click();
  await expect(sheet(page).getByRole("button", { name: "Add to my words (200)" })).toBeVisible();
  await sheet(page).getByRole("button", { name: "Deselect all" }).click();
  await topic(page, name).click();
}

test.describe("without an account", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("an empty Learn offers three ways to get words", async ({ page }) => {
    await startLocal(page);
    await expect(page.getByText("What would you like to practice?")).toBeVisible();
    await expect(page.getByRole("link", { name: /Add your own words/ })).toHaveAttribute("href", "/edit");
    await expect(page.getByRole("button", { name: /Explore starter packs/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Import a list/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "Start", exact: true })).toHaveCount(0);
  });

  test("pairs of a pack can be tried without saving, then added, and Learn can be played", async ({ page }) => {
    await startLocal(page);
    await page.getByRole("button", { name: /Explore starter packs/ }).click();
    // The page's language is known, English is learned; German for an English page.
    await expect(sheet(page).getByLabel("I know")).toHaveValue("en");
    await expect(sheet(page).getByLabel("I’m learning")).toHaveValue("de");
    await expect(sheet(page).getByRole("button", { name: "Try pairs (200)" })).toBeEnabled();

    // Nothing ticked: nothing to try or add, and no warning about it.
    await sheet(page).getByRole("button", { name: "Deselect all" }).click();
    await expect(sheet(page).getByRole("button", { name: "Try pairs (0)" })).toBeDisabled();
    await expect(sheet(page).getByRole("button", { name: "Add to my words (0)" })).toBeDisabled();

    // One topic, then four of its pairs: one can be added, but a board needs five.
    await topic(page, "Food and drinks").click();
    await expect(sheet(page).getByRole("button", { name: "Add to my words (25)" })).toBeEnabled();
    await expand(page, "Food and drinks").click();
    await topic(page, "Food and drinks").click();
    for (const pair of ["water", "bread", "milk", "cheese"]) await entry(page, pair).check();
    await expect(topic(page, "Food and drinks")).toHaveAttribute("aria-checked", "mixed");
    await expect(sheet(page).getByRole("button", { name: "Try pairs (4)" })).toBeDisabled();
    await expect(sheet(page).getByRole("button", { name: "Add to my words (4)" })).toBeEnabled();
    await entry(page, "egg").check();

    // A board with these five, untimed. A match counts; Stop leads back to the same ticks.
    await sheet(page).getByRole("button", { name: "Try pairs (5)" }).click();
    await expect(sheet(page)).toHaveAccessibleName("Try pairs");
    const cells = sheet(page).locator("button[aria-pressed]");
    await expect(cells).toHaveCount(10);
    await cells.filter({ hasText: /^water$/ }).click();
    await cells.filter({ hasText: /^das Wasser$/ }).click();
    await expect(sheet(page).getByText("1 match", { exact: true })).toBeVisible();
    await sheet(page).getByRole("button", { name: "Stop" }).click();
    await expect(sheet(page).getByRole("button", { name: "Try pairs (5)" })).toBeVisible();

    await sheet(page).getByRole("button", { name: "Add to my words (5)" }).click();
    await expect(sheet(page).getByText("Success! Imported 5 pairs.")).toBeVisible();
    // Now "Added" shows, with what can be taken out again.
    await expect(sheet(page).getByRole("tab", { name: "Added" })).toHaveAttribute("aria-selected", "true");
    await expect(sheet(page).getByText("5 pairs").first()).toBeVisible();

    // In Browse the five are greyed, say "Added" and aren't counted.
    await sheet(page).getByRole("tab", { name: "Browse" }).click();
    await expect(entry(page, "water")).toBeDisabled(); // the topic is still open
    await expect(sheet(page).locator("label", { hasText: "water" }).getByText("Added")).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Add to my words (0)" })).toBeDisabled();
    await sheet(page).getByRole("button", { name: "Select all" }).click();
    await expect(sheet(page).getByRole("button", { name: "Add to my words (195)" })).toBeEnabled();
    await expect(sheet(page).getByText("20/25")).toBeVisible();

    await sheet(page).getByRole("button", { name: "Close" }).first().click();
    await expect(sheet(page)).toHaveCount(0);
    // Learn has read its words again: five pairs make a round.
    await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
    await expect(page.getByText("What would you like to practice?")).toHaveCount(0);

    // On Words they are ordinary pairs, in the table's order, with the direction's tag and the topic's.
    await page.goto("/edit");
    await expect.poll(() => words(page)).toEqual(["water", "bread", "milk", "cheese", "egg"]);
    const first = page.locator("main li", { has: page.locator("input[value='water']") }).first();
    await expect(first).toContainText("EN → DE");
    await expect(first).toContainText("Food and drinks");
  });

  test("a pack is taken out by topic, without the pairs that were changed", async ({ page }) => {
    await startLocal(page);
    await openPacksWith(page, "Travel");
    await sheet(page).getByRole("button", { name: "Add to my words (20)" }).click();
    await expect(sheet(page).getByText("Success! Imported 20 pairs.")).toBeVisible();
    await sheet(page).getByRole("button", { name: "Close" }).first().click();

    // One pair is made their own on the Words page.
    await page.goto("/edit");
    await expect.poll(async () => (await words(page)).length).toBe(20);
    const first = page.locator("main input[id^='word1-']").first();
    const was = await first.inputValue();
    await first.fill(`${was}!`);
    await page.getByRole("heading", { name: "Word Editor" }).click();
    await expect(page.getByText("Saved in this browser only.")).toBeVisible();

    await page.getByRole("button", { name: "Starter packs" }).click();
    await expect(sheet(page).getByRole("tab", { name: "Added" })).toHaveAttribute("aria-selected", "true");
    await expect(sheet(page).getByText("19 pairs").first()).toBeVisible();
    await sheet(page).getByRole("button", { name: "Delete Travel" }).click();
    const question = page.getByRole("alertdialog", { name: "Delete 19 word pairs?" });
    await expect(question).toContainText("Travel · EN → DE");
    await expect(question).toContainText("Only unchanged pairs you added from Starter packs are removed.");
    // Cancel changes nothing.
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(sheet(page).getByText("19 pairs").first()).toBeVisible();
    await sheet(page).getByRole("button", { name: "Remove pack" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
    await expect(sheet(page).getByText("Deleted 19 pairs")).toBeVisible();
    // Nothing of the pack is left to take out: back to Browse, where the changed pair's concept can be added again.
    await expect(sheet(page).getByRole("tab")).toHaveCount(0);
    await sheet(page).getByRole("button", { name: "Close" }).first().click();

    // The Words page shows it at once: their pair stays, with the tags it has.
    await expect.poll(() => words(page)).toEqual([`${was}!`]);
    await page.getByRole("tab", { name: "Tags" }).click();
    await expect(page.locator("main input[value='EN → DE']")).toHaveCount(1);
    await expect(page.locator("main input[value='Travel']")).toHaveCount(1);
  });

  test("a prompt for an AI assistant can be copied from Import a list", async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (text: string) => void ((window as unknown as { copied: string }).copied = text) },
        configurable: true,
      });
    });
    await startLocal(page);
    await page.getByRole("button", { name: /Import a list/ }).click();
    await sheet(page).getByRole("button", { name: "Copy prompt" }).click();
    await expect(sheet(page).getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toContain("at most 35 characters");
    await expect(sheet(page).getByRole("button", { name: "Copy prompt" })).toBeVisible({ timeout: 4000 });
  });

  test("choosing the other side's language swaps the two, and the direction is remembered", async ({ page }) => {
    await startLocal(page);
    await page.getByRole("button", { name: /Explore starter packs/ }).click();
    await sheet(page).getByLabel("I know").selectOption("de");
    await expect(sheet(page).getByLabel("I’m learning")).toHaveValue("en");
    await expand(page, "Food and drinks").click();
    await expect(sheet(page).locator("label", { hasText: "das Wasser" })).toContainText("das Wasserwater");
    await sheet(page).getByLabel("I’m learning").selectOption("ja");
    await expect(sheet(page).locator("label", { hasText: "das Wasser" })).toContainText("水");
    await sheet(page).getByRole("button", { name: "Close" }).first().click();

    await page.reload();
    await page.getByRole("button", { name: /Explore starter packs/ }).click();
    await expect(sheet(page).getByLabel("I know")).toHaveValue("de");
    await expect(sheet(page).getByLabel("I’m learning")).toHaveValue("ja");
    expect(await page.evaluate(() => [localStorage.getItem("pl-starter-known"), localStorage.getItem("pl-starter-learning")])).toEqual(['"de"', '"ja"']);
  });

  test("a pasted list is shown first, and can be changed before it's saved", async ({ page }) => {
    await startLocal(page);
    await page.getByRole("button", { name: /Import a list/ }).click();
    await expect(sheet(page)).toHaveAccessibleName("Import a list");
    // The example is four pairs of the starter table, as a list would look.
    await expect(sheet(page).getByTestId("starter-example")).toHaveText("water,das Wasser\nbread,das Brot\nmilk,die Milch\ncheese,der Käse");
    await expect(sheet(page).getByRole("button", { name: "Preview" })).toBeDisabled();

    await sheet(page).getByLabel("Paste a list").fill("one\teins\ntwo\tzwei\nthree\n");
    await sheet(page).getByRole("button", { name: "Preview" }).click();
    await expect(sheet(page)).toHaveAccessibleName("Preview");
    await expect(sheet(page).getByText("Incomplete rows skipped: 1.")).toBeVisible();
    await expect(sheet(page).locator("li")).toHaveText(["OneEins", "TwoZwei"]);

    // Back: the pasted text is still there to add to.
    await sheet(page).getByRole("button", { name: "Back" }).click();
    await sheet(page).getByLabel("Paste a list").fill("one\teins\ntwo\tzwei\nthree\tdrei\nfour\tvier\nfive\tfünf\n");
    await sheet(page).getByRole("button", { name: "Preview" }).click();
    await sheet(page).getByRole("button", { name: "Add to my words (5)" }).click();
    await expect(sheet(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();

    await page.goto("/edit");
    await expect.poll(() => words(page)).toEqual(["One", "Two", "Three", "Four", "Five"]);
    // The same list again has nothing new, and says so without a preview.
    await page.getByRole("button", { name: "Import a list" }).click();
    await sheet(page).getByLabel("Paste a list").fill("one,eins\n");
    await sheet(page).getByRole("button", { name: "Preview" }).click();
    await expect(sheet(page).getByText("Nothing new to import: you already have all the pairs in this file.")).toBeVisible();
  });

  test("Settings can hide the two buttons on Words, never the first steps on Learn", async ({ page }) => {
    await startLocal(page, "/edit");
    await expect(page.getByRole("button", { name: "Starter packs" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Import a list" })).toBeVisible();

    await page.goto("/settings");
    await page.locator("label", { hasText: "Starter packs" }).click();
    await page.goto("/edit");
    await expect(page.getByRole("button", { name: "Import a list" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Starter packs" })).toHaveCount(0);

    await page.goto("/settings");
    await page.locator("label", { hasText: "Import a list" }).click();
    await page.goto("/edit");
    await expect(page.getByRole("button", { name: "How this page works" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Import a list" })).toHaveCount(0);

    await page.goto("/learn");
    await expect(page.getByRole("button", { name: /Explore starter packs/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Import a list/ })).toBeVisible();

    // A hidden button isn't drawn for a moment on a reload either: with the site's scripts held back, the page as it's
    // first drawn has neither.
    await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
    await page.goto("/edit");
    await expect(page.getByRole("button", { name: "How this page works" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Starter packs" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Import a list" })).toBeHidden();
    await page.unroute(/_next\/static\/.*\.js/);

    // The tour says what the Words page shows.
    await page.goto("/settings");
    await page.getByRole("button", { name: "Replay the tour" }).click();
    const card = page.getByRole("dialog");
    for (let i = 0; i < 5; i++) await card.getByRole("button", { name: "Next" }).click();
    await expect(card).toContainText("How this page works");
    await expect(card).toContainText("turn them on in Settings, under Word Editor");
  });

  test("the sheet is in the page's language, and so are the tags a pack makes", async ({ page }) => {
    await startLocal(page);
    await page.goto("/de/learn");
    await page.getByRole("button", { name: /Startpakete entdecken/ }).click();
    await expect(sheet(page)).toHaveAccessibleName("Startpakete");
    await expect(sheet(page).getByLabel("Ich spreche")).toHaveValue("de");
    await expect(sheet(page).getByLabel("Ich lerne")).toHaveValue("en");
    await sheet(page).getByRole("button", { name: "Auswahl aufheben" }).click();
    await sheet(page).getByRole("checkbox", { name: /^Reisen:/ }).click();
    await sheet(page).getByRole("button", { name: /^Zu meinen Wörtern/ }).click();
    await expect(sheet(page).getByRole("tab", { name: "Hinzugefügt" })).toHaveAttribute("aria-selected", "true");
    await sheet(page).getByRole("button", { name: "Schließen" }).first().click();
    await page.goto("/de/edit");
    await page.getByRole("tab", { name: "Tags" }).click();
    await expect(page.locator("main input[value='DE → EN']")).toHaveCount(1);
    await expect(page.locator("main input[value='Reisen']")).toHaveCount(1);
  });

  test("the sheet fits a small phone and a laptop", async ({ page, browserName }) => {
    await startLocal(page);
    for (const viewport of [{ width: 320, height: 568 }, { width: 1280, height: 800 }]) {
      await page.setViewportSize(viewport);
      await page.getByRole("button", { name: /Explore starter packs/ }).click();
      await expect(sheet(page).getByRole("button", { name: "Add to my words (200)" })).toBeVisible();
      await page.waitForTimeout(700); // the sheet has arrived
      const box = (await sheet(page).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
      // Nothing in it is wider than it is.
      const overflow = await sheet(page).evaluate((el) =>
        [...el.querySelectorAll("*")].filter((child) => child.getBoundingClientRect().right > el.getBoundingClientRect().right + 1).length,
      );
      expect(overflow).toBe(0);
      await expect(sheet(page).getByRole("button", { name: "Add to my words (200)" })).toBeInViewport({ ratio: 1 });
      // Escape closes it, and the focus is back on what opened it.
      await page.keyboard.press("Escape");
      await expect(sheet(page)).toHaveCount(0);
      // (WebKit, like a Mac, doesn't give a clicked button the focus, so there's none to give back: testing.md.)
      if (browserName !== "webkit") await expect(page.getByRole("button", { name: /Explore starter packs/ })).toBeFocused();
    }
  });
});

// A target taller than the room above the tour's card keeps its whole outline and runs on behind the card (the app's
// rule since 19 December). It used to end at the card, closing across the middle of what it pointed at.
test.describe("the tour's highlight on a tall target", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("keeps its whole height behind the card", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 });
    await page.goto("/");
    await page.getByRole("button", { name: "Take the tour first" }).click();
    const card = page.getByRole("dialog");
    for (const title of ["This is the Learn page", "Play a round"]) {
      await card.getByRole("button", { name: "Next" }).click();
      await expect(card).toContainText(title);
    }
    await expect(card).toContainText("No words yet? Start with a starter pack.");
    await expect(page.locator("[data-shown]")).toBeVisible();
    await page.waitForTimeout(800);
    const target = (await page.locator("[data-tour='learnStart']").boundingBox())!;
    const hole = (await page.locator("[data-shown]").boundingBox())!;
    const cardBox = (await card.boundingBox())!;
    // The first steps are taller than the room above the card here.
    expect(target.y + target.height).toBeGreaterThan(cardBox.y);
    expect(Math.abs(hole.height - (target.height + 12))).toBeLessThan(2);
    expect(hole.y + hole.height).toBeGreaterThan(cardBox.y);
  });
});

test("an account gets a pack's pairs and tags, and removing it leaves the account as it was", async ({ page }) => {
  const { supabase, userId } = await testAccountClient();
  const count = async () => (await supabase.from("word-pairs").select("id", { count: "exact", head: true }).eq("user_id", userId)).count ?? 0;
  const packTags = async () => (await supabase.from("tags").select("id, name").eq("user_id", userId).in("name", ["EN → DE", "Phrases"])).data ?? [];
  const cleanUp = async () => {
    for (const tag of await packTags()) {
      await supabase.from("word-pairs").delete().eq("user_id", userId).contains("tag_ids", [tag.id]);
      await supabase.from("tags").delete().eq("id", tag.id);
    }
  };
  await cleanUp();
  const before = await count();
  try {
    await page.goto("/edit");
    await page.getByRole("button", { name: "Starter packs" }).click();
    await expect(sheet(page).getByRole("button", { name: "Add to my words (200)" })).toBeVisible();
    await sheet(page).getByRole("button", { name: "Deselect all" }).click();
    await topic(page, "Everyday phrases").click();
    await sheet(page).getByRole("button", { name: "Add to my words (10)" }).click();
    await expect(sheet(page).getByText("Success! Imported 10 pairs.")).toBeVisible();

    expect(await count()).toBe(before + 10);
    const tags = await packTags();
    expect(tags.map((tag) => tag.name).sort()).toEqual(["EN → DE", "Phrases"]);
    const { data: rows } = await supabase.from("word-pairs").select("word1, word2, tag_ids").eq("user_id", userId).contains("tag_ids", [tags[0].id]);
    expect(rows).toHaveLength(10);
    expect(rows!.every((row) => row.tag_ids.length === 2 && tags.every((tag) => row.tag_ids.includes(tag.id)))).toBe(true);

    // Added again: nothing new, nothing doubled.
    await sheet(page).getByRole("tab", { name: "Browse" }).click();
    await expect(sheet(page).getByRole("button", { name: "Add to my words (0)" })).toBeDisabled();

    await sheet(page).getByRole("tab", { name: "Added" }).click();
    await sheet(page).getByRole("button", { name: "Remove pack" }).click();
    await page.getByRole("alertdialog", { name: "Delete 10 word pairs?" }).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(sheet(page).getByText("Deleted 10 pairs")).toBeVisible();
    expect(await count()).toBe(before);
    expect(await packTags()).toEqual([]);
  } finally {
    await cleanUp();
  }
});
