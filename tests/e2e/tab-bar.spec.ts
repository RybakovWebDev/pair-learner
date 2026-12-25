import { expect, test, type Page } from "@playwright/test";

// The tab bar and the header in every language (20 December 2026). Up to 999px the bar is at the bottom; before, it moved up
// from 680px, where the name went onto two lines, the bar touched the language button and "Einstellungen" ran out of it.
// At the bottom every name has at least 14px on both sides, so it never meets the round end of its tab. Where the names don't
// all fit (the narrowest phones), only the symbols show.

test.use({ storageState: { cookies: [], origins: [] } });

const LANGS = ["", "de", "es", "fr", "it", "nl", "pl", "pt-br", "tr", "uk", "ja", "ko"];

/** Goes to Learn as someone without an account, who has both the tabs and the "Sign in" button: the fullest header. */
async function openLearn(page: Page, lang: string, baseURL: string) {
  await page.context().addCookies([{ name: "pl-local", value: "1", url: baseURL }]);
  await page.goto(`/${lang ? `${lang}/` : ""}learn`);
  await expect(page.locator("[data-tab-bar] a").first()).toBeVisible();
}

const measure = (page: Page) =>
  page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>("[data-tab-bar]")!;
    const header = bar.closest("header")!;
    const name = header.querySelector("a")!.getBoundingClientRect();
    const buttons = [...header.querySelectorAll("button")].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0);
    const box = bar.getBoundingClientRect();
    const tabs = [...bar.querySelectorAll("a")].map((tab) => {
      const { left, right, width } = tab.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(tab.lastElementChild!);
      const word = range.getBoundingClientRect();
      return { left, right, width, room: Math.min(word.left - left, right - word.right) };
    });
    return {
      bar: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
      tabs,
      symbolsOnly: bar.hasAttribute("data-symbols-only"),
      nameHeight: name.height,
      beforeBar: box.left - name.right,
      afterBar: Math.min(...buttons.map((b) => b.left)) - box.right,
      between: buttons.length > 1 ? buttons[1].left - buttons[0].right : null,
      sideways: document.documentElement.scrollWidth - innerWidth,
    };
  });

test("at the bottom every name has its room, or only the symbols show", async ({ page, baseURL }) => {
  test.setTimeout(90_000);
  for (const lang of LANGS) {
    await openLearn(page, lang, baseURL!);
    for (const width of [320, 344, 360, 375, 393, 430, 600, 680, 768, 820, 999]) {
      await page.setViewportSize({ width, height: 800 });
      const where = `${lang || "en"} ${width}px`;
      // (The bar looks again as its width changes, before the next frame.)
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const { bar, tabs, symbolsOnly, nameHeight, sideways } = await measure(page);
      expect(bar.top, where).toBeGreaterThan(700);
      expect(bar.left, where).toBeGreaterThanOrEqual(15.5);
      expect(tabs[0].left, where).toBeGreaterThanOrEqual(bar.left + 4);
      expect(tabs[3].right, where).toBeLessThanOrEqual(bar.right - 4);
      expect(sideways, where).toBeLessThanOrEqual(0);
      if (!symbolsOnly) for (const tab of tabs) expect(tab.room, where).toBeGreaterThanOrEqual(13.5);
      if (width >= 360) expect(symbolsOnly, where).toBe(false);
      // On a tablet there's room for equal tabs, and for the rest of the header at the top.
      if (width >= 600) for (const tab of tabs) expect(tab.width, where).toBeCloseTo(tabs[0].width, 0);
      if (width >= 680) expect(nameHeight, where).toBeLessThan(40);
    }
  }
});

test("at the top the name, the tabs and the buttons keep clear of each other", async ({ page, baseURL }) => {
  for (const lang of LANGS) {
    await openLearn(page, lang, baseURL!);
    for (const width of [1000, 1024, 1045, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const where = `${lang || "en"} ${width}px`;
      const { bar, tabs, symbolsOnly, nameHeight, beforeBar, afterBar, between } = await measure(page);
      expect(bar.bottom, where).toBeLessThan(64);
      expect(nameHeight, where).toBeLessThan(40);
      expect(symbolsOnly, where).toBe(false);
      for (const tab of tabs) expect(tab.room, where).toBeGreaterThanOrEqual(17);
      expect(beforeBar, where).toBeGreaterThanOrEqual(7.5);
      // At least as far from the language button as that is from the theme button.
      expect(afterBar, where).toBeGreaterThanOrEqual(between! - 0.5);
    }
  }
});

test("names that don't fit never show, also before React runs", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
  await openLearn(page, "de", baseURL!);
  expect((await measure(page)).symbolsOnly).toBe(true);
});

test("with symbols only, screen readers still read the names, and they return with the room", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openLearn(page, "de", baseURL!);
  const settings = page.getByRole("link", { name: "Einstellungen" });
  await expect(settings).toBeVisible();
  const word = settings.locator(":scope > :last-child");
  await expect.poll(async () => (await word.boundingBox())!.width).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 390, height: 700 });
  await expect.poll(async () => (await word.boundingBox())!.width).toBeGreaterThan(50);
  await page.setViewportSize({ width: 320, height: 700 });
  await expect.poll(async () => (await word.boundingBox())!.width).toBeLessThanOrEqual(1);
  await settings.click();
  await expect(page).toHaveURL(/\/de\/settings$/);
  expect((await measure(page)).symbolsOnly).toBe(true);
});

// The longer "Sign in" of a language ran out of a narrow window: on a 360px phone in French, Polish and Japanese, on a 320px one in
// every language (found 2026-12-25). Nothing scrolled sideways, so only its place shows it.
test("on a narrow phone the name and the buttons stay inside the window, clear of each other", async ({ page }) => {
  test.setTimeout(60_000);
  for (const lang of LANGS) {
    await page.goto(`/${lang}`);
    const header = page.getByRole("banner");
    await expect(header.locator("[data-opens-sign-in]")).toBeVisible();
    for (const width of [280, 300, 320, 344, 359, 360, 375, 390]) {
      await page.setViewportSize({ width, height: 700 });
      const where = `${lang || "en"} ${width}px`;
      const { name, buttons } = await header.evaluate((el) => ({
        name: el.querySelector("a")!.getBoundingClientRect().toJSON() as DOMRect,
        buttons: [...el.querySelectorAll("button")].map((b) => b.getBoundingClientRect().toJSON() as DOMRect).filter((b) => b.width > 0),
      }));
      expect(buttons, where).toHaveLength(3);
      expect(name.left, where).toBeGreaterThanOrEqual(11.5);
      expect(buttons[2].right, where).toBeLessThanOrEqual(width - 11.5);
      expect(buttons[0].left - name.right, where).toBeGreaterThanOrEqual(0);
      for (const [i, button] of buttons.entries()) {
        // Room for a finger, and none on top of the next.
        expect(button.width, where).toBeGreaterThanOrEqual(35.5);
        expect(button.height, where).toBeGreaterThanOrEqual(39.5);
        if (i > 0) expect(button.left - buttons[i - 1].right, where).toBeGreaterThanOrEqual(3.5);
      }
    }
  }
});

test("on a tablet the page, its messages and the tour stay clear of the bar", async ({ page, baseURL }) => {
  await page.setViewportSize({ width: 820, height: 1000 });
  await openLearn(page, "", baseURL!);
  // The tour opens by itself on a first visit, or from Settings.
  const card = page.getByRole("dialog");
  if (!(await card.isVisible().catch(() => false))) {
    await page.goto("/settings");
    await page.getByRole("button", { name: "Replay the tour" }).click();
  }
  await expect(card.getByRole("button", { name: "Next" })).toBeVisible();
  await page.waitForTimeout(500);
  const box = (await card.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await measure(page)).bar.top);
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  // It leads back to where it was started; another address meanwhile would be interrupted by that.
  await expect(page).toHaveURL(/\/settings$/);
  await expect(page.getByRole("button", { name: "Replay the tour" })).toBeVisible();

  for (const path of ["/settings", "/account", "/edit"]) {
    await page.goto(path);
    await expect(page.locator("main h1")).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const last = await page.locator("main > :first-child").evaluate((el) => el.getBoundingClientRect().bottom);
    expect(last, path).toBeLessThanOrEqual((await measure(page)).bar.top);
  }
});
