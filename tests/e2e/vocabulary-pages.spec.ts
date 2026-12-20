import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

// The two pages about word lists: one's own list on a board, and the prompt that gets a list from an AI assistant.
test.use({ storageState: { cookies: [], origins: [] } });

const board = (page: Page) => page.getByRole("region", { name: "Try it here" });
const cells = (page: Page) => board(page).locator("button[aria-pressed]");
const dealt = async (page: Page) => (await cells(page).allInnerTexts()).map((text) => text.trim());
const list = (page: Page) => page.getByRole("textbox", { name: "Your list" });
const play = (page: Page) => page.getByRole("button", { name: "Play this list" }).click();

const PAIRS = [["Uno", "One"], ["Dos", "Two"], ["Tres", "Three"], ["Cuatro", "Four"], ["Cinco", "Five"]];
const WORDS = PAIRS.flat().sort();

async function matchOne(page: Page, first: string, second: string) {
  const cell = (text: string) => cells(page).filter({ hasText: new RegExp(`^\\s*${text}\\s*$`) });
  await cell(first).click();
  await cell(second).click();
  await expect(cell(first)).toHaveAttribute("data-state", "matched");
}

test.describe("Your own list as a game", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/vocabulary-list-game");
    await expect.poll(async () => (await dealt(page)).filter(Boolean).length).toBe(10);
  });

  test("the example can be played at once", async ({ page }) => {
    await expect(list(page)).toHaveValue(/^water, das Wasser\nbread, das Brot\n/);
    const word = (await dealt(page))[0];
    const line = (await list(page).inputValue()).split("\n").find((l) => l.toLowerCase().startsWith(`${word.toLowerCase()}, `))!;
    await matchOne(page, word, line.split(", ")[1].replace(/^./, (c) => c.toUpperCase()));
  });

  for (const [name, between] of [["commas", ","], ["tabs, as copied from a spreadsheet", "\t"]])
    test(`a list pasted with ${name} is played, and nothing is sent or saved`, async ({ page }) => {
      const sent: string[] = [];
      page.on("request", (request) => request.method() !== "GET" && sent.push(request.url()));
      await list(page).fill(PAIRS.map((pair) => pair.join(between)).join("\n"));
      await play(page);
      await expect.poll(async () => (await dealt(page)).sort()).toEqual(WORDS);
      await expect(page.getByText("5 pairs", { exact: true })).toBeVisible();
      await matchOne(page, "Tres", "Three");
      expect(sent).toEqual([]);
      await page.reload();
      await expect(list(page)).toHaveValue(/^water, das Wasser/);
    });

  test("a file is played and shown in the field", async ({ page }) => {
    await page.locator('input[type="file"]').setInputFiles({
      name: "words.csv", mimeType: "text/csv", buffer: Buffer.from(PAIRS.map((pair) => pair.join(";")).join("\n")),
    });
    await expect.poll(async () => (await dealt(page)).sort()).toEqual(WORDS);
    await expect(list(page)).toHaveValue(PAIRS.map((pair) => pair.join(", ")).join("\n"));
  });

  test("the example comes in the language chosen, and one's own list isn't lost to it", async ({ page }) => {
    const menu = page.getByLabel("Example list");
    await expect(menu.locator("option")).toHaveCount(11);
    await menu.selectOption({ label: "Spanish" });
    await expect(list(page)).toHaveValue(/^water, el agua\nbread, el pan\n/);
    await expect.poll(async () => (await dealt(page)).some((word) => /^(El|La) /.test(word))).toBe(true);

    const own = PAIRS.map((pair) => pair.join(",")).join("\n");
    await list(page).fill(own);
    await play(page);
    await expect(menu.locator("option:checked")).toHaveText("Your list");
    await menu.selectOption({ label: "French" });
    await expect(list(page)).toHaveValue(/^water, l’eau\n/);
    await expect.poll(async () => (await dealt(page)).some((word) => /^(Le |La |L’)/.test(word))).toBe(true);
    await menu.selectOption({ label: "Your list" });
    await expect(list(page)).toHaveValue(own);
    await expect.poll(async () => (await dealt(page)).sort()).toEqual(WORDS);
  });

  test("a list that can't be played says why, and the board stays", async ({ page }) => {
    const before = await dealt(page);
    await list(page).fill("uno,one\ndos,two");
    await play(page);
    await expect(page.getByText("Add at least 5 pairs to play.")).toBeVisible();
    await list(page).fill("a,b,c");
    await play(page);
    await expect(page.getByText(/more than 2 columns/)).toBeVisible();
    expect(await dealt(page)).toEqual(before);
    await list(page).fill("");
    await expect(page.getByRole("button", { name: "Play this list" })).toBeDisabled();
  });
});

test("the prompt is in the page as built, in its language, and the button copies it", async ({ page, request }) => {
  const prompt = Object.entries(JSON.parse(readFileSync("src/i18n/messages/de.json", "utf8")) as Record<string, string>).find(([key]) =>
    key.startsWith("I want to practice vocabulary"),
  )![1];
  expect(await (await request.get("/de/ai-vocabulary-list")).text()).toContain(prompt.slice(0, 60));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void ((window as unknown as { copied: string }).copied = text) },
    });
  });
  await page.goto("/de/ai-vocabulary-list");
  await page.getByRole("button", { name: "Prompt kopieren" }).click();
  await expect(page.getByRole("button", { name: "Kopiert" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { copied: string }).copied)).toBe(prompt);
  await expect(page.locator("blockquote")).toHaveText(prompt);
});

test("the AI page shows a list as an assistant writes it, and the same list as a game", async ({ page }) => {
  await page.goto("/ai-vocabulary-list");
  const answer = page.getByTestId("answer-example");
  await expect(answer).toHaveText(/^das Auto, car\nder Bus, bus\n/);
  await page.getByLabel("I’m learning").selectOption({ label: "Spanish" });
  await expect(answer).toHaveText(/^el coche, car\nel autobús, bus\n/);
  const lines = (await answer.innerText()).split("\n").map((line) => line.split(", ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)));
  expect(lines).toHaveLength(10);
  await expect.poll(async () => (await dealt(page)).filter((word) => lines.some((line) => line[0] === word)).length).toBe(5);
  const word = (await dealt(page)).find((text) => lines.some((line) => line[0] === text))!;
  await matchOne(page, word, lines.find((line) => line[0] === word)![1]);
});

test("the pages lead to each other", async ({ page }) => {
  await page.goto("/ai-vocabulary-list");
  await page.getByRole("link", { name: "paste the list into Pair Learner" }).click();
  await expect(page).toHaveURL(/\/vocabulary-list-game$/);
  await page.getByRole("link", { name: "200 everyday words" }).click();
  await expect(page).toHaveURL(/\/everyday-words$/);
});
