import { expect, test, type Page } from "@playwright/test";

// The homepage demo board uses the same game board as /learn, with emoji pairs and its own endless toggle.
const DEMO_PAIRS: [string, string][] = [
  ["🔥", "💧"],
  ["😀", "😢"],
  ["🌞", "🌧️"],
  ["👍", "👎"],
  ["😈", "😇"],
  ["🔑", "🔒"],
  ["🍅", "🍏"],
  ["😼", "🐶"],
  ["🍔", "🍟"],
  ["💡", "🔌"],
];
const partner = (w: string) => {
  const p = DEMO_PAIRS.find(([a, b]) => a === w || b === w)!;
  return p[0] === w ? p[1] : p[0];
};

test.use({ storageState: { cookies: [], origins: [] } });

const cells = (page: Page) => page.getByRole("region", { name: "Try it here" }).locator("button[aria-pressed]");
const cell = (page: Page, w: string) => cells(page).filter({ hasText: new RegExp(`^\\s*${w}\\s*$`, "u") });
const words = async (page: Page) => (await cells(page).allInnerTexts()).map((t) => t.trim());

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(cells(page)).toHaveCount(10);
  // The demo shows a placeholder board until the real one is dealt.
  await expect
    .poll(async () => {
      const w = await words(page);
      return w.length === 10 && w.every((x) => DEMO_PAIRS.flat().includes(x));
    })
    .toBe(true);
});

test("the demo board can be played", async ({ page }) => {
  const w = (await words(page))[0];
  await cell(page, w).click();
  await cell(page, partner(w)).click();
  await expect(cell(page, w)).toHaveAttribute("aria-label", /matched/);
});

test("the second word of a pair doesn't flash in the selected colour before it turns red", async ({ page }) => {
  const [first] = await words(page);
  const second = (await words(page)).slice(5).find((w) => w !== partner(first))!;
  const colour = (w: string) => cell(page, w).evaluate((el) => getComputedStyle(el).backgroundColor);
  await cell(page, first).click();
  await page.waitForTimeout(400);
  const selected = await colour(first);
  await cell(page, second).hover();
  await page.mouse.down();
  await page.waitForTimeout(300);
  expect(await colour(second)).not.toBe(selected);
  await page.mouse.up();
  await expect(cell(page, second)).toHaveAttribute("data-look", "incorrect");
});

test("the demo's endless mode replaces a matched pair after it fades out", async ({ page }) => {
  await page.locator("label", { hasText: "Endless mode" }).click();
  await expect(page.getByRole("checkbox", { name: "Endless mode" })).toBeChecked();
  await expect(cells(page)).toHaveCount(10);
  await page.waitForTimeout(500); // the re-dealt board fades in
  const w = (await words(page))[0];
  await cell(page, w).click();
  await cell(page, partner(w)).click();
  await expect(cell(page, w)).toHaveAttribute("aria-label", /matched/);
  await expect(cell(page, w)).toHaveCount(0);
  await expect(cells(page)).toHaveCount(10);
});

for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 720 }])
  test(`at ${viewport.width}px the sign-in panel keeps still while Google swaps its button for the one with your profile`, async ({ page }) => {
  await page.setViewportSize(viewport);
  // Google first draws a plain button, then puts the one with the profile under it, and only then takes the first away.
  // Asked for with the page's language (?hl=en).
  await page.route(/^https:\/\/accounts\.google\.com\/gsi\/client(\?|$)/, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.google = { accounts: { id: { initialize() {}, renderButton(el) {
        window.emptyHeight = el.parentElement.offsetHeight;
        const add = (name) => { const b = document.createElement("div"); b.style.height = "40px"; b.style.width = "240px"; b.textContent = name; el.append(b); return b; };
        const plain = add("plain");
        window.showProfile = () => add("profile");
        window.removePlain = () => plain.remove();
      } } } };`,
    })
  );
  await page.reload();
  await page.getByRole("button", { name: "Sign in", exact: true }).first().click();
  const button = page.locator("#g_id_signin");
  await expect(button).toContainText("plain");
  const card = button.locator("xpath=..");
  const heights = async () => [(await button.boundingBox())!.height, (await card.boundingBox())!.height];
  await page.waitForTimeout(400); // the panel has opened
  const before = await heights();
  expect(await page.evaluate("window.emptyHeight")).toBe(before[1]); // nor while the first one loads
  await page.evaluate("window.showProfile()");
  expect(await heights()).toEqual(before);
  await page.evaluate("window.removePlain()");
  expect(await heights()).toEqual(before);
});

test("Faster refills slides out under endless mode, shares the choice with Settings, and takes no taps while it's away", async ({ page }) => {
  const demo = page.getByRole("region", { name: "Try it here" });
  const faster = demo.getByRole("checkbox", { name: /Faster refills/ });
  const row = demo.locator("label", { hasText: "Faster refills" });
  const heightOf = () => row.evaluate((el) => el.parentElement!.getBoundingClientRect().height);
  await expect(faster).toBeHidden(); // closed: no room, nothing to reach
  expect(await heightOf()).toBe(0);
  await expect(faster).not.toBeChecked();

  await demo.locator("label", { hasText: "Endless mode" }).click();
  const heights = await row.evaluate(async (el) => {
    const seen: number[] = [];
    for (const start = performance.now(); performance.now() - start < 450; ) {
      await new Promise(requestAnimationFrame);
      seen.push(Math.round(el.parentElement!.getBoundingClientRect().height));
    }
    return seen;
  });
  expect(heights.filter((h) => h > 2 && h < heights.at(-1)! - 2).length).toBeGreaterThan(3); // it slides...
  expect(heights.every((h, i) => i === 0 || h >= heights[i - 1])).toBe(true); // ...one way
  await row.click();
  await expect(faster).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("pl-faster-refills"))).toBe("true");

  await demo.locator("label", { hasText: "Endless mode" }).click();
  await expect(faster).not.toBeChecked(); // shows off at once...
  await row.click({ force: true }); // ...and a tap on its way out changes nothing
  expect(await page.evaluate(() => localStorage.getItem("pl-faster-refills"))).toBe("true");
  await expect.poll(heightOf).toBe(0);

  await page.goto("/settings");
  await page.locator("label", { hasText: "Endless mode" }).click();
  await expect(page.getByRole("checkbox", { name: /Faster refills/ })).toBeChecked();
});

test("the heart beats under the mouse and when tapped, and one beat at a time", async ({ page }) => {
  const heart = page.locator("section", { has: page.getByRole("heading", { name: "Free, with no ads" }) }).locator("svg").first();
  const beats = () => heart.evaluate((el) => el.getAnimations({ subtree: true }).length);
  await heart.scrollIntoViewIfNeeded();
  expect(await beats()).toBe(0);
  await heart.hover();
  await expect.poll(beats).toBe(1);
  await heart.click(); // already beating
  expect(await beats()).toBe(1);
  await expect.poll(beats).toBe(0);
  await heart.click();
  await expect.poll(beats).toBe(1);
});
