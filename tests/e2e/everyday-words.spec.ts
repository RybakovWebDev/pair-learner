import { readFileSync } from "node:fs";

import { expect, test, type Page } from "@playwright/test";

// The Everyday words page: the starter pack's 200 words on a board and as a table that's in the page as built.
test.use({ storageState: { cookies: [], origins: [] } });

const rows = readFileSync("public/starter/Everyday.tsv", "utf8").trim().split(/\r?\n/).map((line) => line.split("\t"));
const column = (code: string) => rows.slice(1).map((row) => row[rows[0].indexOf(code)]);

const board = (page: Page) => page.getByRole("region", { name: /^(Try it here|Hier ausprobieren)$/ });
const cells = (page: Page) => board(page).locator("button[aria-pressed]");
const dealt = async (page: Page) => (await cells(page).allInnerTexts()).map((text) => text.trim());

/** Clicks a dealt word of the left column and its partner, and waits for the match. */
async function matchOne(page: Page, left: string[], right: string[]) {
  await expect.poll(async () => (await dealt(page)).some((word) => left.includes(word))).toBe(true);
  const word = (await dealt(page)).find((text) => left.includes(text))!;
  const cell = (text: string) => cells(page).filter({ hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`, "u") });
  await cell(word).click();
  await cell(right[left.indexOf(word)]).click();
  await expect(cell(word)).toHaveAttribute("data-state", "matched");
}

test("the 200 words are in the page as built, for German on the English page and English on the others", async ({ request }) => {
  const english = await (await request.get("/everyday-words")).text();
  expect(english.match(/<td lang="de">/g)).toHaveLength(200);
  for (const word of ["das Wasser", "der Käse", ...column("de").slice(-3)]) expect(english, word).toContain(`<td lang="de">${word}</td>`);
  expect(english.match(/<caption>/g)).toHaveLength(10);

  const japanese = await (await request.get("/ja/everyday-words")).text();
  expect(japanese.match(/<td lang="en">/g)).toHaveLength(200);
  expect(japanese).toContain("<td>水</td><td lang=\"en\">water</td>");
  expect(japanese).toContain("<title>日常の英単語200語：ゲームとリスト · Pair Learner</title>");
});

test("the board can be played with the page's words", async ({ page }) => {
  await page.goto("/everyday-words");
  await expect(cells(page)).toHaveCount(10);
  await matchOne(page, column("en"), column("de"));
});

test("another language changes the board and the table", async ({ page }) => {
  await page.goto("/everyday-words");
  const menu = page.getByLabel("I’m learning");
  await expect(menu).toHaveValue("de");
  await expect(menu.locator("option")).toHaveCount(11); // every language but the page's own
  await menu.selectOption({ label: "Spanish" });

  const tables = page.locator("table");
  await expect(tables).toHaveCount(10);
  await expect(tables.first().locator("th")).toHaveText(["English", "Spanish"]);
  await expect(page.locator('td[lang="es"]')).toHaveCount(200);
  await expect(tables.first().locator("tbody tr").first()).toHaveText("waterel agua");
  await matchOne(page, column("en"), column("es"));

  // And back to the one the page came with, which needs nothing fetched.
  await menu.selectOption("de");
  await expect(page.locator('td[lang="de"]')).toHaveCount(200);
});

test("a German page is German, with English to learn", async ({ page }) => {
  await page.goto("/de/everyday-words");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Englisch für den Alltag: 200 Wörter als Spiel und als Liste");
  await expect(page.getByText("Pair Learner ist ein kostenloses Spiel zum Wörterlernen")).toBeVisible();
  await expect(page.locator("table").first().locator("th")).toHaveText(["Deutsch", "Englisch"]);
  await matchOne(page, column("de"), column("en"));
});

test("the table stays when the starter packs' table can't be fetched, and the page says so", async ({ page }) => {
  await page.route("**/starter/Everyday.tsv", (route) => route.abort());
  await page.goto("/everyday-words");
  const menu = page.getByLabel("I’m learning");
  await menu.selectOption("fr");
  await expect(page.getByText("The words could not be loaded. Check your connection and try again.")).toBeVisible();
  await expect(menu).toHaveValue("de");
  await expect(page.locator('td[lang="de"]')).toHaveCount(200);
});

test("the way to keep the words leads to the home page", async ({ page }) => {
  await page.goto("/de/everyday-words");
  await page.getByRole("link", { name: "Startseite" }).click();
  await expect(page).toHaveURL(/\/de$/);
});

test("the end of the home page leads here and to the comparison, and the footer doesn't", async ({ page, request }) => {
  // In the page as built, for search engines, in each language's own addresses.
  expect(await (await request.get("/")).text()).toContain('href="/everyday-words"');
  expect(await (await request.get("/de")).text()).toContain('href="/de/everyday-words"');
  await page.goto("/support");
  await expect(page.locator("footer").getByRole("link", { name: "Privacy policy" })).toBeVisible();
  await expect(page.locator('a[href="/everyday-words"]')).toHaveCount(0);

  await page.goto("/");
  const more = page.getByRole("navigation", { name: "Word lists and comparisons" });
  await expect(more.getByRole("link")).toHaveCount(4);
  await more.getByRole("link", { name: "Everyday German: 200 words in a game and a list" }).click();
  await expect(page).toHaveURL(/\/everyday-words$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Everyday German: 200 words in a game and a list");
});
