import { expect, test } from "@playwright/test";

// What search engines and the previews of shared links get to see.
test.use({ storageState: { cookies: [], origins: [] } });

const SITE = "https://pairlearner.app";

for (const [path, title] of [
  ["/", "Pair Learner: word matching game with your own vocabulary"],
  ["/match-madness-alternative", "Match Madness alternative with your own words · Pair Learner"],
  ["/everyday-words", "200 everyday German words in a matching game · Pair Learner"],
  ["/vocabulary-list-game", "Turn your vocabulary list into a matching game · Pair Learner"],
  ["/ai-vocabulary-list", "Make a vocabulary list with AI: prompt to copy · Pair Learner"],
  ["/support", "Support · Pair Learner"],
  ["/privacy", "Privacy policy · Pair Learner"],
  ["/delete-account", "Delete your account · Pair Learner"],
]) {
  test(`${path} has its own title, address and preview`, async ({ page }) => {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
    await expect(page.locator("h1")).toHaveCount(1);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical!.replace(/\/$/, "")).toBe(`${SITE}${path}`.replace(/\/$/, ""));
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "index, follow");
    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", title);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    const image = new URL((await page.locator('meta[property="og:image"]').first().getAttribute("content"))!);
    const answer = await page.request.get(image.pathname + image.search);
    expect(answer.headers()["content-type"]).toBe("image/png");
  });
}

test("pages that need an account stay out of searches", async ({ request }) => {
  for (const path of ["/learn", "/edit", "/account", "/settings"])
    expect(await (await request.get(path)).text(), path).toContain('<meta name="robots" content="noindex"/>');
});

test("robots.txt leads to the sitemap, and every page in it exists", async ({ request }) => {
  expect(await (await request.get("/robots.txt")).text()).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  const pages = [...(await (await request.get("/sitemap.xml")).text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  expect(pages).toHaveLength(8 * 12); // the eight public pages in each language
  for (const address of pages) expect((await request.get(new URL(address).pathname)).status(), address).toBe(200);
});

test("the game can be played on the Match Madness page", async ({ page }) => {
  await page.goto("/match-madness-alternative");
  const demo = page.getByRole("region", { name: "Try it here" });
  await demo.getByText("Capitals").click();
  const cell = (word: string) => demo.locator("button[aria-pressed]").filter({ hasText: word });
  const capitals: Record<string, string> = {
    France: "Paris", Japan: "Tokyo", Italy: "Rome", Spain: "Madrid", Egypt: "Cairo",
    Canada: "Ottawa", Norway: "Oslo", Greece: "Athens", Kenya: "Nairobi", Peru: "Lima",
  };
  const dealt = async () =>
    (await demo.locator("button[aria-pressed]").allInnerTexts()).map((t) => t.trim()).find((t) => t in capitals);
  await expect.poll(dealt).toBeTruthy();
  const country = (await dealt())!;
  await cell(country).click();
  await cell(capitals[country]).click();
  await expect(cell(country)).toHaveAttribute("aria-label", /matched/);
});

test("an answer unfolds and folds back smoothly, and turns around when clicked on its way", async ({ page }) => {
  await page.goto("/");
  const question = page.getByText("How does the matching game work?");
  const answer = page.getByText("You see two columns of words");
  await question.scrollIntoViewIfNeeded();
  /** The answer's height in each frame for a while after a click (or two clicks, `turnAfter` ms apart). */
  const film = (turnAfter?: number) =>
    question.evaluate(async (summary: HTMLElement, turnAfter) => {
      // The question's own height less its summary: a closed details hides what's inside without changing its size.
      const open = () => summary.parentElement!.getBoundingClientRect().height - summary.getBoundingClientRect().height;
      const seen: number[] = [];
      summary.click();
      const start = performance.now();
      let turned = turnAfter === null;
      while (performance.now() - start < 500) {
        await new Promise(requestAnimationFrame);
        if (!turned && performance.now() - start > turnAfter!) (summary.click(), (turned = true));
        seen.push(Math.round(open()));
      }
      return seen;
    }, turnAfter ?? null);
  const between = (seen: number[], full: number) => seen.filter((h) => h > 2 && h < full - 2).length;

  const opening = await film();
  const full = opening.at(-1)!;
  expect(full).toBeGreaterThan(30);
  expect(between(opening, full)).toBeGreaterThan(4);
  await expect(answer).toBeVisible();
  const closing = await film();
  expect(between(closing, full)).toBeGreaterThan(3);
  expect(closing.at(-1)).toBe(0);
  await expect(answer).toBeHidden();

  // Turned around halfway, it goes back from where it was: no jump.
  const turned = await film(120);
  const jumps = turned.slice(1).map((h, i) => Math.abs(h - turned[i]));
  expect(Math.max(...jumps)).toBeLessThan(full / 2);
  expect(turned.at(-1)).toBe(0);
});

test("the home page's answers are closed at first, can be found while closed, and lead to the Match Madness page", async ({ page, request }) => {
  expect(await (await request.get("/")).text()).toContain("CSV or Excel file with two columns");
  expect(await (await request.get("/")).text()).toContain("Pair Learner has no AI in it");
  await page.goto("/");
  const link = page.getByRole("link", { name: "See how it compares with Match Madness" });
  await expect(link).toBeHidden();
  await page.getByText("Is it like the matching games in other language apps?").click();
  await link.click();
  await expect(page).toHaveURL(/match-madness-alternative/);
  await expect(page.locator("footer")).not.toContainText("Match Madness");
});
