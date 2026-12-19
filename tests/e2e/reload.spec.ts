import { expect, test, type Page } from "@playwright/test";

// What a reload shows while the page finds out what's there (owner, 2026-12-19: on a phone in "Local only" nearly every
// page jumped on a reload). Each page's first frames are recorded; nothing may move, and nothing may show that then goes.

test.use({ storageState: { cookies: [], origins: [] } });

async function startLocal(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Start without an account" }).first().click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Skip tour" }).click();
  await expect(page).toHaveURL(/\/learn$/);
}

/** Records, on every frame of the next page load, where the elements found by `selectors` are (left, top, width, height),
 * or that they aren't there. Read with `frames(page)`. */
async function recordFrames(page: Page, selectors: Record<string, string>) {
  await page.addInitScript((selectors) => {
    const seen: Record<string, string[]> = {};
    (window as unknown as { __frames: typeof seen }).__frames = seen;
    const look = () => {
      for (const [name, selector] of Object.entries(selectors)) {
        const el = document.querySelector<HTMLElement>(selector);
        const r = el?.getBoundingClientRect();
        const now = !el || !r || r.height === 0 || getComputedStyle(el).visibility === "hidden" ? "none" : `${Math.round(r.left)},${Math.round(r.top)}+${Math.round(r.width)}x${Math.round(r.height)}`;
        const list = (seen[name] ??= []);
        if (list.at(-1) !== now) list.push(now);
      }
      if (performance.now() < 5000) requestAnimationFrame(look);
    };
    document.addEventListener("DOMContentLoaded", look);
  }, selectors);
}
/** The site's scripts come 600 ms late, as on a phone, so the frames before React runs can be seen. */
const slowScripts = (page: Page) =>
  page.route(/_next\/static\/.*\.js/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 600));
    await route.continue();
  });

const frames = (page: Page) => page.evaluate(() => (window as unknown as { __frames: Record<string, string[]> }).__frames);

test("Learn with fewer than five pairs shows the way to add them from the first frame, and nothing moves", async ({ page }) => {
  await startLocal(page);
  // The page as it is once the words are known, as the next visit should show it at once.
  await expect(page.getByText("What would you like to practice?")).toBeVisible();
  await recordFrames(page, {
    settings: "[data-tour='learnOptions']",
    shortage: "[data-tour='learnStart']",
    start: "main button[aria-keyshortcuts='Space']",
  });
  await page.reload();
  await expect(page.getByText("What would you like to practice?")).toBeVisible();
  await page.waitForTimeout(1200);
  const seen = await frames(page);
  // Before the scripts the page has only its title; then each part is where it stays.
  expect(seen.start).toEqual(["none"]);
  expect(seen.shortage.filter((place) => place !== "none")).toHaveLength(1);
  expect(seen.settings.filter((place) => place !== "none")).toHaveLength(1);
});

test("the Word Editor of an empty library in this browser has its note and says it's empty from the first frame", async ({ page }) => {
  await startLocal(page);
  await page.goto("/edit");
  await expect(page.getByText("No word pairs yet.")).toBeVisible();
  await recordFrames(page, {
    note: "main [class*='localNote']",
    search: "#search-input",
    placeholders: "main [role=status][aria-label='Loading word pairs']",
    empty: "main p[class*='nothing']",
  });
  await page.reload();
  await expect(page.getByText("No word pairs yet.")).toBeVisible();
  await page.waitForTimeout(1200);
  const seen = await frames(page);
  expect(seen.placeholders).toEqual(["none"]);
  // There before the scripts, and where it stays; so is what's below it.
  expect(seen.note).toHaveLength(1);
  expect(seen.search).toHaveLength(1);
  expect(seen.empty.filter((place) => place !== "none")).toHaveLength(1);
});

test("an account's Word Editor has no note about this browser, also before it knows whose it is", async ({ browser }) => {
  // Signed in: the saved session of the test account.
  const context = await browser.newContext({ storageState: "playwright/.auth/user.json" });
  const page = await context.newPage();
  await recordFrames(page, { note: "main [class*='localNote']" });
  await page.goto("/edit");
  await expect(page.locator("main input[id^='word1-']").first()).toBeVisible();
  expect((await frames(page)).note).toEqual(["none"]);
  await context.close();
});

test("Settings keeps room for its game options from the first frame, in every language and width", async ({ page }) => {
  for (const [path, width] of [["/settings", 390], ["/de/settings", 320], ["/uk/settings", 375], ["/ja/settings", 1280]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await recordFrames(page, { about: "main section:last-of-type h2", reset: "main section:last-of-type" });
    await page.goto(path);
    await page.waitForTimeout(1200);
    const seen = await frames(page);
    expect(seen.about, `${path} ${width}px`).toHaveLength(1);
  }
});

for (const local of [true, false])
  test(`the header has its sign-in button from the first frame${local ? " in Local only" : ""}, and nothing in it moves`, async ({ page }) => {
    if (local) await startLocal(page);
    await page.setViewportSize({ width: 393, height: 852 });
    await recordFrames(page, {
      // The globe, the first of the buttons at the end: they all moved when the sign-in button came late.
      theme: "header [class*='_end'] button",
      signIn: "header button[data-opens-sign-in]",
    });
    await slowScripts(page);
    await page.goto("/de");
    await expect(page.getByRole("banner").getByRole("button", { name: "Anmelden" })).toBeVisible();
    await page.waitForTimeout(1200);
    const seen = await frames(page);
    expect(seen.theme).toHaveLength(1);
    expect(seen.signIn).toHaveLength(1);
  });

test("signed in, the header never shows a sign-in button, also before it knows who it is", async ({ browser }) => {
  const context = await browser.newContext({ storageState: "playwright/.auth/user.json", viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  await recordFrames(page, { signIn: "header button[data-opens-sign-in]" });
  await slowScripts(page);
  await page.goto("/privacy");
  await page.waitForTimeout(1500);
  expect((await frames(page)).signIn).toEqual(["none"]);
  await context.close();
});

// The parts of Learn fade in when they arrive, not when the page opens: on a reload the whole page faded in (2026-12-19).
async function watchFades(page: Page) {
  await page.addInitScript(() => {
    const faded: string[] = [];
    (window as unknown as { __faded: string[] }).__faded = faded;
    const look = () => {
      for (const part of document.querySelectorAll<HTMLElement>("main [data-fades]")) {
        const opacity = parseFloat(getComputedStyle(part).opacity);
        if (opacity < 0.99 && part.getBoundingClientRect().height > 0 && getComputedStyle(part).visibility !== "hidden") faded.push(`${part.dataset.tour ?? part.tagName} ${opacity.toFixed(2)}`);
      }
      if (performance.now() < 4000) requestAnimationFrame(look);
    };
    document.addEventListener("DOMContentLoaded", look);
  });
}
const faded = (page: Page) => page.evaluate(() => (window as unknown as { __faded: string[] }).__faded);

test("Learn doesn't fade in on a reload, also with too few pairs in this browser", async ({ page }) => {
  await startLocal(page);
  await expect(page.getByText("What would you like to practice?")).toBeVisible();
  await watchFades(page);
  await slowScripts(page);
  await page.reload();
  await expect(page.getByText("What would you like to practice?")).toBeVisible();
  await page.waitForTimeout(800);
  expect(await faded(page)).toEqual([]);
});

test("Learn doesn't fade in on a reload with an account's words, and what arrives later still does", async ({ browser }) => {
  const context = await browser.newContext({ storageState: "playwright/.auth/user.json", viewport: { width: 393, height: 852 } });
  const page = await context.newPage();
  await watchFades(page);
  await slowScripts(page);
  await page.goto("/learn");
  await expect(page.locator("main button[aria-pressed]:not([aria-label^='Loading'])").first()).toBeVisible();
  await page.waitForTimeout(800);
  expect(await faded(page)).toEqual([]);

  // A round's counters arrive: they fade in (the least opacity they're drawn with, frame by frame, from Start on).
  const least = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let lowest = 1;
        const end = performance.now() + 800;
        const look = () => {
          const counters = document.querySelector<HTMLElement>("main [class*='counters']");
          if (counters) lowest = Math.min(lowest, parseFloat(getComputedStyle(counters).opacity));
          if (performance.now() < end) requestAnimationFrame(look);
          else resolve(lowest);
        };
        requestAnimationFrame(look);
      }),
  );
  await page.keyboard.press("Space");
  expect(await least).toBeLessThan(0.9);
  await page.keyboard.press("Escape");
  await context.close();
});

for (const local of [true, false])
  test(`the home page is drawn as it stays from the first frame${local ? " in Local only" : ""}`, async ({ page }) => {
    if (local) await startLocal(page);
    for (const width of [393, 375]) {
      await page.setViewportSize({ width, height: 852 });
      await recordFrames(page, {
        practice: "main [aria-labelledby='start-title']",
        footer: "footer",
        demo: "main [data-tour='homeDemo']",
      });
      // Whether the topic switch scrolls, and where it fades, on every frame.
      await page.addInitScript(() => {
        const seen: string[] = [];
        (window as unknown as { __switch: string[] }).__switch = seen;
        const look = () => {
          const track = document.querySelector("main [role=radiogroup]");
          if (track) {
            // As it's drawn: in Safari the fade was still on its way in, stopped, for as long as the page loaded.
            const lane = track.firstElementChild!;
            const fades = `${getComputedStyle(lane).getPropertyValue("--fade-left")}/${getComputedStyle(lane).getPropertyValue("--fade-right")}`;
            const now = (["data-scrolls", "data-more-left", "data-more-right"].filter((a) => track.hasAttribute(a)).join(" ") || "fits") + " " + fades;
            if (seen.at(-1) !== now) seen.push(now);
          }
          if (performance.now() < 4000) requestAnimationFrame(look);
        };
        document.addEventListener("DOMContentLoaded", look);
      });
      await slowScripts(page);
      await page.goto("/de");
      await page.waitForTimeout(1500);
      const seen = await frames(page);
      expect(seen.practice, `${width}px`).toHaveLength(1);
      expect(seen.footer, `${width}px`).toHaveLength(1);
      expect(seen.demo, `${width}px`).toHaveLength(1);
      expect(await page.evaluate(() => (window as unknown as { __switch: string[] }).__switch), `${width}px`).toHaveLength(1);
      await page.unrouteAll();
    }
  });
