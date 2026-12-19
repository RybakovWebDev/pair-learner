import { expect, test, type Page } from "@playwright/test";

// What a page shows before any of the site's JavaScript has run: that's what a visitor sees first. All of it is held back
// here, so whatever would flash for a moment stays.
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

const COLOURS = { dark: "rgb(7, 36, 39)", light: "rgb(224, 243, 245)" };

async function openWithoutScripts(page: Page, path: string, theme?: string) {
  if (theme) await page.context().addCookies([{ name: "color-theme", value: theme, domain: "localhost", path: "/" }]);
  await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
  await page.goto(path);
}

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const barColour = (page: Page) =>
  page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((m) => !m.media || matchMedia(m.media).matches)
        ?.content,
  );

for (const [theme, device, shown] of [
  [undefined, "light", "dark"],
  ["dark", "light", "dark"],
  ["light", "dark", "light"],
  ["auto", "light", "light"],
  ["auto", "dark", "dark"],
] as const)
  test(`the first paint has the colours of the theme "${theme ?? "none chosen"}" on a ${device} device`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: device });
    for (const path of ["/", "/learn", "/settings", "/privacy"]) {
      await openWithoutScripts(page, path, theme);
      expect(await background(page), path).toBe(COLOURS[shown]);
      expect(await barColour(page), path).toBe({ dark: "#072427", light: "#e0f3f5" }[shown]);
    }
    // The choice on the Settings page: the filled part is behind the right word.
    await page.goto("/settings");
    const title = { dark: "Dark", light: "Light", auto: "Automatic" }[theme ?? "dark"];
    const chosen = await page.getByRole("radiogroup", { name: "Theme" }).evaluate((group) => {
      const fill = group.querySelector("span")!.getBoundingClientRect();
      const labels = [...group.querySelectorAll("label")];
      const behind = labels.find((label) => Math.abs(label.getBoundingClientRect().left - fill.left) < 2)!;
      const colours = labels.map((label) => getComputedStyle(label).color);
      const odd = labels.find((_, i) => colours.filter((c) => c === colours[i]).length === 1)!;
      return [behind.textContent, odd.textContent];
    });
    expect(chosen).toEqual([title, title]);
  });

test("the first paint has the right symbol on the theme button", async ({ page }) => {
  for (const [theme, rays] of [["dark", 0], ["light", 8]] as const) {
    await openWithoutScripts(page, "/", theme);
    // The sun has eight rays, the moon none.
    await expect(page.getByRole("button", { name: "Darkmode toggle" }).locator("svg:visible")).toHaveCount(1);
    await expect(page.getByRole("button", { name: "Darkmode toggle" }).locator("svg:visible line")).toHaveCount(rays);
  }
});

const tabs = (page: Page) => page.getByRole("navigation", { name: "Pages" });

for (const [name, viewport] of [["phone", PHONE], ["desktop", DESKTOP]] as const) {
  test(`signed in, the first paint on a ${name} already has the tabs and the page`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const [path, title] of [["/learn", "Learn"], ["/edit", "Word Editor"], ["/account", "Account"], ["/settings", "Settings"]]) {
      await openWithoutScripts(page, path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(tabs(page)).toBeVisible();
      // On a phone these pages start with their own title.
      await expect(page.getByRole("link", { name: "Pair Learner", exact: true })).toBeVisible({ visible: name === "desktop" });
    }
    await page.goto("/");
    await expect(tabs(page)).toBeVisible();
    await expect(page.getByRole("link", { name: "Start learning" })).toBeVisible({ visible: name === "desktop" });
    await expect(page.getByRole("button", { name: /sign in/i })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "Practice with your own words" })).toBeHidden();
  });

  test.describe(() => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test(`signed out, the first paint on a ${name} has the way in and no tabs`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openWithoutScripts(page, "/");
      await expect(tabs(page)).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Start learning" })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Practice with your own words" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Pair Learner", exact: true })).toBeVisible();

      // Nothing of these pages: such a visitor is on their way to the home page.
      for (const [path, title] of [["/edit", "Word Editor"], ["/account", "Account"]]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1, name: title })).toHaveCount(0);
      }
    });
  });
}

test("a refresh in the middle of a page is there from the first paint; another page starts at its top", async ({ page }) => {
  // Safari goes back by itself only once the page has shown its top. Chrome doesn't at all, when told so here.
  await page.addInitScript(() => {
    history.scrollRestoration = "manual";
    document.addEventListener("DOMContentLoaded", () => (document.documentElement.dataset.at = String(scrollY)));
  });
  await page.setViewportSize(PHONE);
  await openWithoutScripts(page, "/");
  await page.evaluate(() => scrollTo(0, 900));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-at", "900");
  await page.goto("/privacy");
  await expect(page.locator("html")).toHaveAttribute("data-at", "0");
});

test("a link from an email that no longer works leads to the home page", async ({ page }) => {
  await page.goto("/auth/confirm?token_hash=not-a-real-one&type=email");
  await expect(page).toHaveURL(/\/\?error=auth_error$/);
  await page.goto("/auth/confirm");
  await expect(page).toHaveURL(/\/\?error=auth_error$/);
});

test.describe("a tap before the scripts run", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // On a slow connection the page is there seconds before its scripts (4.5 s and 12 s on slow 3G, 2026-12-19), and a
  // button tapped meanwhile did nothing, also once they had come.
  test("is done once the scripts have come, and only once", async ({ page }) => {
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route(/_next\/static\/.*\.js/, async (route) => {
      await held;
      await route.continue();
    });
    await page.goto("/", { waitUntil: "commit" });
    await page.getByRole("button", { name: "Start now" }).click();
    await page.waitForTimeout(300);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);

    release();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.waitForTimeout(800);
    await expect(page.getByRole("alertdialog")).toBeVisible();

    // Once the scripts are there, a tap is just a tap.
    await page.getByRole("alertdialog").getByRole("button").first().click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await page.getByRole("button", { name: "Start now" }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByRole("alertdialog")).toBeVisible();
  });
});
