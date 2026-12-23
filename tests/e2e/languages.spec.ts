import { expect, test, type Page } from "@playwright/test";

// The site in the app's twelve languages: English at the addresses without a prefix, the others at /de/... and so on. The
// choice is remembered in a cookie, and an English address then leads to the same page in that language.

const LANG_COOKIE = "pl-language";

const setLanguage = (page: Page, lang: string) =>
  page.context().addCookies([{ name: LANG_COOKIE, value: lang, domain: "localhost", path: "/" }]);
const languageCookie = async (page: Page) =>
  (await page.context().cookies()).find((cookie) => cookie.name === LANG_COOKIE)?.value;

test.beforeEach(async ({ page }) => {
  await page.context().clearCookies({ name: LANG_COOKIE });
});

test("a German page is German before any of the site's scripts run", async ({ page }) => {
  await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
  await page.goto("/de");
  await expect(page.locator("html")).toHaveAttribute("lang", "de");
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName(/alles/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("auf deine Art.");
  await page.goto("/de/settings");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Einstellungen");
});

test("each page names its address and the same page in every language", async ({ page }) => {
  await page.goto("/de/privacy");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://pairlearner.app/de/privacy");
  const alternates = await page.locator('link[rel="alternate"][hreflang]').evaluateAll((links) =>
    Object.fromEntries(links.map((link) => [link.getAttribute("hreflang"), link.getAttribute("href")])),
  );
  expect(Object.keys(alternates)).toHaveLength(13);
  expect(alternates["en"]).toBe("https://pairlearner.app/privacy");
  expect(alternates["pt-BR"]).toBe("https://pairlearner.app/pt-br/privacy");
  expect(alternates["x-default"]).toBe("https://pairlearner.app/privacy");

  await page.goto("/privacy");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://pairlearner.app/privacy");
});

test("the globe button switches the language and remembers it", async ({ page }) => {
  await page.goto("/settings");
  await page.getByRole("button", { name: "Language", exact: true }).click();
  const list = page.getByRole("banner").getByRole("list", { name: "Language" });
  await expect(list.getByRole("link")).toHaveCount(12);
  await expect(list.getByRole("link", { name: "English" })).toHaveAttribute("aria-current", "true");
  await list.getByRole("link", { name: "Deutsch" }).click();

  await expect(page).toHaveURL(/\/de\/settings$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Einstellungen");
  expect(await languageCookie(page)).toBe("de");

  // An English address now leads to the German page, before anything is drawn.
  await page.goto("/learn");
  await expect(page).toHaveURL(/\/de\/learn$/);
  // Links stay German.
  await expect(page.getByRole("link", { name: "Wörter" }).first()).toHaveAttribute("href", "/de/edit");

  // Back to English, from the row in Settings: an English address then stays English.
  await page.goto("/de/settings");
  await page.getByRole("button", { name: /: Deutsch$/ }).click();
  await page.getByRole("main").getByRole("list", { name: "Sprache" }).getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/settings$/);
  expect(await languageCookie(page)).toBe("en");
  await page.goto("/learn");
  await expect(page).toHaveURL(/localhost:\d+\/learn$/);
});

test("in Settings the languages unfold inside the card and fold back", async ({ page }) => {
  await page.goto("/settings");
  const row = page.getByRole("button", { name: "Language: English" });
  const list = page.getByRole("main").getByRole("list", { name: "Language" });
  const below = page.getByRole("heading", { name: "Game" });
  const gameTop = () => below.evaluate((heading) => heading.getBoundingClientRect().top + window.scrollY);

  const closedAt = await gameTop();
  await row.click();
  await expect(row).toHaveAttribute("aria-expanded", "true");
  await expect(list.getByRole("link")).toHaveCount(12);
  // It takes room on the page, so what's below moves down, and it can be reached all the way to the last one.
  await expect.poll(gameTop).toBeGreaterThan(closedAt + 400);
  await list.getByRole("link", { name: "한국어" }).scrollIntoViewIfNeeded();
  await expect(list.getByRole("link", { name: "한국어" })).toBeInViewport();

  // The language in use closes it, and nothing changes.
  await list.getByRole("link", { name: "English" }).click();
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await expect(page).toHaveURL(/localhost:\d+\/settings$/);
  await expect.poll(gameTop).toBe(closedAt);

  // So does a click anywhere else, and Escape.
  await row.click();
  await page.getByRole("heading", { name: "Settings" }).click();
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await row.click();
  await page.keyboard.press("Escape");
  await expect(row).toHaveAttribute("aria-expanded", "false");
  await expect(row).toBeFocused();
});

test("an address with a language never moves, and English-only pages stay", async ({ page }) => {
  await setLanguage(page, "de");
  await page.goto("/fr/privacy");
  await expect(page).toHaveURL(/\/fr\/privacy$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.goto("/error");
  await expect(page).toHaveURL(/localhost:\d+\/error$/);
  // The search and the part after # come along.
  await page.goto("/privacy?from=test#top");
  await expect(page).toHaveURL(/\/de\/privacy\?from=test#top$/);
});

test("the sitemap lists every public page in every language", async ({ request }) => {
  const xml = await (await request.get("/sitemap.xml")).text();
  expect(xml.match(/<url>/g)).toHaveLength(8 * 12);
  expect(xml).toContain("<loc>https://pairlearner.app</loc>");
  expect(xml).toContain("<loc>https://pairlearner.app/ja/match-madness-alternative</loc>");
  expect(xml).toContain("<loc>https://pairlearner.app/uk/everyday-words</loc>");
  expect(xml).toContain('hreflang="pt-BR" href="https://pairlearner.app/pt-br/privacy"');
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // On a phone the globe is far from the right edge, and the menu, lined up with the globe's right side, went out of the
  // window at the left: half of every name was cut off on a 320 px phone (found 2026-12-19).
  for (const width of [320, 360, 375, 390, 1280]) {
    test(`the header's menu of languages stays inside a window ${width} px wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      for (const address of ["/de/privacy", "/privacy", "/uk"]) {
        await page.goto(address);
        await page.getByRole("banner").getByRole("button", { name: /^(Sprache|Language|Мова)$/ }).click();
        const list = page.getByRole("banner").getByRole("list");
        await expect(list.getByRole("link")).toHaveCount(12);
        const box = (await list.boundingBox())!;
        expect(box.x, address).toBeGreaterThanOrEqual(8);
        expect(box.x + box.width, address).toBeLessThanOrEqual(width - 8);
        // Every name can be read in full.
        for (const name of await list.locator("a span").evaluateAll((spans) => spans.map((s) => s.getBoundingClientRect().left))) {
          expect(name).toBeGreaterThanOrEqual(8);
        }
      }
    });
  }

  // Google draws a stand-in button until its own one has loaded, in the language of wherever the visitor is unless the
  // script is asked for one (it was Georgian for half a second on a German page, 2026-12-19).
  test("Google's sign-in script is asked for in the page's language", async ({ page }) => {
    for (const [address, hl, signIn] of [["/de", "de", "Anmelden"], ["/pt-br", "pt-BR", "Entrar"], ["/", "en", "Sign in"]]) {
      const asked: string[] = [];
      await page.route(/accounts\.google\.com\/gsi\/client/, (route) => {
        asked.push(route.request().url());
        return route.fulfill({ contentType: "text/javascript", body: "" });
      });
      await page.goto(address);
      await page.getByRole("banner").getByRole("button", { name: signIn, exact: true }).click();
      await expect.poll(() => asked.length).toBeGreaterThan(0);
      expect(new URL(asked[0]).searchParams.get("hl")).toBe(hl);
      await page.unrouteAll();
    }
  });
});
