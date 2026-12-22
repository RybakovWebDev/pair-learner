import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

import { STARTER_LANGUAGES } from "../../src/data/starter";
import { boardWords, matchWords, waitForBoardToSettle, wordCells } from "./helpers";

// "Only pairs with all selected tags", the switch under the tags on Learn (20 December 2026, the same in the apps). In
// "Local only", with words from the starter packs: nothing leaves the browser.

test.use({ storageState: { cookies: [], origins: [] }, actionTimeout: 10_000 });

/** How many pairs the topics used here have. */
const TOPICS: Record<string, number> = { "Food and drinks": 25, Travel: 20 };

const sheet = (page: Page) => page.getByRole("dialog");
const tagsRow = (page: Page) => page.getByRole("button", { name: /^Tags/ });
const list = (page: Page) => page.getByRole("group", { name: "Tags to play with" });
const tag = (page: Page, name: string) => list(page).getByRole("checkbox", { name, exact: true });
const matchAll = (page: Page) => list(page).getByRole("checkbox", { name: "Only pairs with all selected tags" });

/** A toggle hides its real checkbox, so its label is clicked, as a person would. */
const flip = (page: Page) => list(page).locator("label", { hasText: "Only pairs with all selected tags" }).click();

/** English words on the left, German or Spanish ones on the right, of these topics. */
function packWords(topics: string[], learning: ("de" | "es")[]) {
  const rows = readFileSync("public/starter/Everyday.tsv", "utf8").split(/\r?\n/).slice(1).filter(Boolean).map((row) => row.split("\t"));
  const word = (row: string[], language: (typeof STARTER_LANGUAGES)[number]) => row[2 + STARTER_LANGUAGES.indexOf(language)];
  const chosen = rows.filter((row) => topics.includes(row[1]));
  return chosen.flatMap((row) => learning.map((language) => [word(row, "en"), word(row, language)] as const));
}

/** Starts without an account and adds these topics for each language; "all" adds every topic. */
async function library(page: Page, learning: string[], topics: string[] | "all") {
  await page.addInitScript(() => localStorage.setItem("pl-tour-seen", "true"));
  await page.goto("/");
  await page.getByRole("button", { name: "Start without an account" }).first().click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("button", { name: /Explore starter packs/ }).click();
  for (const [i, language] of learning.entries()) {
    if (i > 0) await sheet(page).getByRole("tab", { name: "Browse" }).click();
    await sheet(page).getByLabel("I’m learning").selectOption(language);
    // The topics show before the table of words has come, which then ticks them all: on a real network that takes a moment.
    const add = sheet(page).getByRole("button", { name: /^Add to my words/ });
    await expect(add).toHaveText(/\([1-9]\d*\)/);
    if (topics !== "all") {
      const deselect = sheet(page).getByRole("button", { name: "Deselect all" });
      if (await deselect.isVisible()) await deselect.click(); // the ticks may stay for the next language
      for (const topic of topics) {
        const box = sheet(page).getByRole("checkbox", { name: new RegExp(`^${topic}:`) });
        if ((await box.getAttribute("aria-checked")) !== "true") await box.click();
      }
      await expect(add).toHaveText(`Add to my words (${topics.reduce((sum, topic) => sum + TOPICS[topic], 0)})`);
    }
    await add.click();
    await expect(sheet(page).getByText(/^Success!/)).toBeVisible();
  }
  await sheet(page).getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeEnabled();
}

/** The pairs that can be on the board, seen over several deals. */
async function dealtWords(page: Page, deals: number) {
  const seen = new Set<string>();
  for (let i = 0; i < deals; i++) {
    await waitForBoardToSettle(page);
    for (const word of (await boardWords(page)).right) seen.add(word);
    await page.getByRole("button", { name: /^Refresh list/ }).click();
  }
  return [...seen];
}

test("two languages and two topics: only the German food words play, and all of them again without the switch", async ({ page }) => {
  await library(page, ["de", "es"], ["Food and drinks", "Travel"]);
  const germanFood = packWords(["food"], ["de"]);
  const isGermanFood = (word: string) => germanFood.some(([, german]) => german === word);

  await tagsRow(page).click();
  await expect(matchAll(page)).toBeDisabled(); // every tag is ticked: the whole library plays
  await tag(page, "All tags").click();
  await tag(page, "EN → DE").click();
  await tag(page, "Food and drinks").click();
  await expect(tagsRow(page)).toHaveText("Tags2 of 4");
  await flip(page);
  await expect(matchAll(page)).toBeChecked();
  await expect(tagsRow(page)).toHaveText("Tags2 of 4, all required");
  await page.keyboard.press("Escape");
  expect((await dealtWords(page, 6)).filter((word) => !isGermanFood(word))).toEqual([]);

  // A whole round of them.
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await waitForBoardToSettle(page);
  const { left, right } = await boardWords(page);
  for (const word of right) expect(isGermanFood(word), word).toBe(true);
  for (const english of left) {
    const german = germanFood.filter(([first]) => first === english).map(([, second]) => second);
    await matchWords(page, english, right.find((word) => german.includes(word))!);
  }
  await expect(page.locator("p", { hasText: "Matches:" }).locator("xpath=following-sibling::p")).toHaveText("5");
  await page.getByRole("button", { name: "Stop" }).click();

  // It's remembered. The ticks aren't, as before.
  await page.reload();
  await expect(tagsRow(page)).toHaveText("TagsAll");
  await tagsRow(page).click();
  await expect(matchAll(page)).not.toBeChecked();
  await tag(page, "All tags").click();
  await tag(page, "EN → DE").click();
  await tag(page, "Food and drinks").click();
  await expect(matchAll(page)).toBeChecked();

  // Off: Spanish food words and German travel words are there too.
  await flip(page);
  await expect(tagsRow(page)).toHaveText("Tags2 of 4");
  await page.keyboard.press("Escape");
  const union = await dealtWords(page, 8);
  const has = (pairs: readonly (readonly [string, string])[]) => union.some((word) => !isGermanFood(word) && pairs.some(([, second]) => second === word));
  expect(has(packWords(["food"], ["es"])), "Spanish food").toBe(true);
  expect(has(packWords(["travel"], ["de"])), "German travel").toBe(true);
});

test("tags that no pair has together: the help names the switch and turns it off", async ({ page }) => {
  await library(page, ["de", "es"], ["Food and drinks"]);
  await tagsRow(page).click();
  await tag(page, "Food and drinks").click();
  await flip(page);
  await page.keyboard.press("Escape");
  await expect(page.getByText("No pairs with all these tags")).toBeVisible();
  await expect(page.getByText(/^Turn off “Only pairs with all selected tags”, choose fewer tags/)).toBeVisible();
  await page.getByRole("button", { name: /^Turn off/ }).click();
  await expect(page.getByRole("button", { name: "Start", exact: true })).toBeVisible();
  await expect(tagsRow(page)).toHaveText("Tags2 of 3");
  await expect(wordCells(page)).toHaveCount(10);
});

test("the switch stays in view under a long list, also on a small phone, and the arrow keys reach it", async ({ page }) => {
  await library(page, ["de", "es"], "all");
  for (const size of [{ width: 320, height: 568 }, { width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    await page.reload();
    await tagsRow(page).click();
    await expect(list(page).getByRole("checkbox")).toHaveCount(14); // All tags, 12 tags, the switch
    await page.waitForTimeout(300); // open
    const measured = await list(page).evaluate((group) => {
      const at = (el: Element) => el.getBoundingClientRect();
      const boxes = [...group.querySelectorAll("label")];
      const last = boxes.at(-1)!;
      return {
        inside: at(last).bottom <= at(group).bottom && at(last).right <= at(group).right,
        inWindow: at(group).bottom <= innerHeight && at(group).left >= 0,
        scrolls: group.firstElementChild!.scrollHeight > group.firstElementChild!.clientHeight,
        sideways: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(measured, `${size.width}`).toEqual({ inside: true, inWindow: true, scrolls: true, sideways: false });
  }
  await tag(page, "All tags").focus();
  await page.keyboard.press("Space");
  for (let i = 0; i < 13; i++) await page.keyboard.press("ArrowDown");
  await expect(matchAll(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(matchAll(page)).toBeChecked();
});
