import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  E2E_PREFIX,
  boardWords,
  cleanupE2EData,
  expectBoardReady,
  matchWords,
  partnerOf,
  standStill,
  testAccountClient,
  wordCells,
} from "./helpers";

// The layout follows the app's: on a phone a tab bar at the bottom and one column; from 680px on (iPad, Mac, desktop)
// two columns of cards in the Word Editor and larger words during a round; from 1000px on the tabs at the top.
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };

const tabs = (page: Page) => page.getByRole("navigation", { name: "Pages" });
const box = async (page: Page, index = 0) => (await wordCells(page).nth(index).boundingBox())!;
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("on a phone the tabs are at the bottom, lead to every page, and step aside for a round", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/learn");
  await expectBoardReady(page);
  const bar = (await tabs(page).boundingBox())!;
  expect(bar.y).toBeGreaterThan(PHONE.height - 110);
  expect(bar.y + bar.height).toBeLessThanOrEqual(PHONE.height);

  for (const [name, title] of [["Words", "Word Editor"], ["Account", "Account"], ["Settings", "Settings"], ["Learn", "Learn"]]) {
    await tabs(page).getByRole("link", { name }).click();
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    await expect(tabs(page).getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    // What's last on the page can be scrolled clear of the bar.
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const last = await page.locator("main > :first-child").evaluate((el) => el.getBoundingClientRect().bottom);
    expect(last).toBeLessThanOrEqual(bar.y);
  }

  await expectBoardReady(page);
  await page.getByRole("button", { name: "Start" }).click();
  await expect(tabs(page)).toBeHidden();
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(tabs(page)).toBeVisible();
});

test("on a wide screen the tabs are at the top and stay there", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/edit");
  await expect(page.locator('input[id^="word1-"]').first()).toBeVisible();
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(200);
  const bar = (await tabs(page).boundingBox())!;
  expect(bar.y).toBeGreaterThanOrEqual(0);
  expect(bar.y + bar.height).toBeLessThan(64);
  expect(Math.abs(bar.x + bar.width / 2 - DESKTOP.width / 2)).toBeLessThan(10);
});

test("a round's words grow on a wide screen, and still fit it", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/learn");
  await expectBoardReady(page);
  const fontSize = () => wordCells(page).first().locator("span").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const [before, fontBefore] = [await box(page), await fontSize()];
  expect(before.height).toBeGreaterThan(58);
  expect(before.height).toBeLessThan(66);
  expect(before.width).toBeGreaterThan(340);

  await page.getByRole("button", { name: "Start" }).click();
  await standStill(page);
  expect((await box(page)).height).toBeGreaterThan(90);
  expect(await fontSize()).toBeGreaterThan(fontBefore * 1.4);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await expect(page.getByRole("button", { name: "Stop" })).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Stop" }).click();

  // Eight rows on a low laptop screen: they move together instead.
  await page.getByRole("radio", { name: "8", exact: true }).check();
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.getByRole("button", { name: "Start" }).click();
  await standStill(page);
  expect((await box(page)).height).toBeGreaterThan(58);
  expect((await box(page, 1)).y).toBeGreaterThanOrEqual((await box(page, 0)).y + (await box(page, 0)).height + 3);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("a round's words keep their size on a phone", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/learn");
  await expectBoardReady(page);
  const before = await box(page);
  await page.getByRole("button", { name: "Start" }).click();
  await standStill(page);
  expect((await box(page)).height).toBeCloseTo(before.height, 0);
});

test("the Word Editor has one, two or three columns, filled row by row, and starts high on a laptop", async ({ page }) => {
  const cards = page.locator("main li").filter({ has: page.locator('input[id^="word1-"]') });
  await page.goto("/edit");
  await expect(cards.nth(3)).toBeVisible();
  for (const [width, columns] of [[390, 1], [800, 2], [1100, 2], [1440, 3]]) {
    await page.setViewportSize({ width, height: 800 });
    const places = await cards.evaluateAll((all) => all.slice(0, 4).map((card) => card.getBoundingClientRect()).map(({ x, y }) => ({ x, y })));
    const firstRow = places.filter(({ y }) => Math.abs(y - places[0].y) < 1);
    expect(firstRow, `${width}px`).toHaveLength(columns);
    expect(firstRow.map(({ x }) => x)).toEqual(firstRow.map(({ x }) => x).sort((p, q) => p - q));
    expect(places[columns].x).toBeCloseTo(places[0].x, 0);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    // 444px since 2026-12-19: Starter packs and Import a list share a line, each with a line of text above it.
    if (width >= 1000) expect(places[0].y, `${width}px`).toBeLessThan(450);
  }
});

test("on a laptop Learn has its settings beside the board, and all of it in view", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/learn");
  await expectBoardReady(page);
  const start = (await page.getByRole("button", { name: "Start" }).boundingBox())!;
  expect((await box(page)).x).toBeGreaterThan(start.x + start.width);
  await expect(wordCells(page).last()).toBeInViewport({ ratio: 1 });

  await page.setViewportSize(PHONE);
  const below = (await page.getByRole("button", { name: "Start" }).boundingBox())!;
  expect((await box(page)).y).toBeGreaterThan(below.y + below.height);
});

test("on a tall screen the counters are right above the board", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto("/learn");
  await expectBoardReady(page);
  await page.getByRole("button", { name: "Start" }).click();
  await standStill(page);
  const counters = (await page.getByText("Matches:").locator("..").boundingBox())!;
  expect((await box(page)).y - counters.y - counters.height).toBeLessThan(40);
});

test("Start glides to its new place, and a word can be picked meanwhile", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/learn");
  await expectBoardReady(page);
  const result = await page.evaluate(async () => {
    const button = [...document.querySelectorAll<HTMLElement>("main button")].find((b) => b.firstChild?.textContent === "Start")!;
    const before = button.getBoundingClientRect().top;
    button.click();
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const soon = button.getBoundingClientRect().top;
    const overflow = document.documentElement.scrollHeight - window.innerHeight; // a scrollbar would flash
    const word = document.querySelector<HTMLElement>("main button[aria-pressed]")!;
    word.click();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const picked = word.getAttribute("aria-pressed");
    await new Promise((resolve) => setTimeout(resolve, 600));
    return { before, soon, overflow, after: button.getBoundingClientRect().top, picked };
  });
  expect(result.after - result.before).toBeGreaterThan(100);
  expect(Math.abs(result.soon - result.before)).toBeLessThan((result.after - result.before) * 0.6);
  expect(result.overflow).toBeLessThanOrEqual(0);
  expect(result.picked).toBe("true");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Stop" }).click();
  expect((await page.getByRole("button", { name: "Start" }).boundingBox())!.y).toBeCloseTo(result.before, 0);
});

test("Start and Stop travel without a bump at the end or blinking words, and the tabs come back after", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/learn");
  await expectBoardReady(page);
  await page.getByRole("button", { name: "Refresh list" }).click(); // words that faded in are the ones that blinked
  await page.waitForTimeout(600);

  /** Presses the button like a finger, and films the next 700 ms. */
  const film = async (name: string) => {
    const button = page.getByRole("button", { name, exact: true });
    const at = (await button.boundingBox())!;
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(80);
    const frames = button.evaluate(async (el) => {
      const seen: { top: number; word: number; tabs: number }[] = [];
      for (const start = performance.now(); performance.now() - start < 900; ) {
        await new Promise(requestAnimationFrame);
        const bar = document.querySelector("[data-tab-bar]")!;
        seen.push({
          top: el.getBoundingClientRect().top,
          word: Number(getComputedStyle(document.querySelector("main button[aria-pressed] [data-text]")!).opacity),
          tabs: bar.getClientRects().length && getComputedStyle(bar).visibility === "visible" ? Number(getComputedStyle(bar).opacity) : 0,
        });
      }
      return seen;
    });
    await page.waitForTimeout(50);
    await page.mouse.up();
    return frames;
  };

  for (const name of ["Start", "Stop"]) {
    const frames = await film(name);
    const last = frames.at(-1)!.top;
    const arrived = frames.findIndex((frame) => Math.abs(frame.top - last) < 1);
    for (const frame of frames.slice(arrived)) expect(Math.abs(frame.top - last), name).toBeLessThan(1);
    expect(Math.min(...frames.map((frame) => frame.word)), name).toBe(1);
    if (name === "Start") continue;
    const left = frames.findIndex((frame) => Math.abs(frame.top - frames[0].top) > 10);
    expect(Math.max(...frames.slice(left, arrived).map((frame) => frame.tabs))).toBe(0);
    expect(frames.at(-1)!.tabs).toBe(1);
  }
});

test("what a round doesn't need fades out while Start travels, and leaves nothing behind", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/learn");
  await expectBoardReady(page);
  /** How visible a text is in each of the next frames: 0 once it's gone. */
  const film = (button: string, text: string) =>
    page.getByRole("button", { name: button, exact: true }).evaluate(async (el: HTMLElement, text) => {
      const seen: number[] = [];
      el.click();
      for (const start = performance.now(); performance.now() - start < 700; ) {
        await new Promise(requestAnimationFrame);
        const found = [...document.querySelectorAll("main p")].find((p) => p.textContent === text);
        seen.push(found ? Number(getComputedStyle(found.closest("[data-fades]")!).opacity) : 0);
      }
      return seen;
    }, text);
  for (const [button, text] of [["Start", "Number of rows"], ["Stop", "Matches:"]]) {
    const seen = await film(button, text);
    expect(seen[0], button).toBeGreaterThan(0.5);
    expect(seen.filter((opacity) => opacity > 0.05 && opacity < 0.95).length, button).toBeGreaterThan(3);
    expect(seen.at(-1), button).toBe(0);
  }
  // The last round's result has faded out already when it goes: no copy of it may flash up.
  await page.getByRole("button", { name: "Clear last round results" }).waitFor({ state: "detached" });
  await expect(page.locator("main > [inert]")).toHaveCount(0);
});

test("R brings other words, and the keys on the buttons show for a moment, then under the mouse", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/learn");
  await expectBoardReady(page);
  const words = async () => (await wordCells(page).allInnerTexts()).join();
  const hint = page.getByText("Space", { exact: true }).locator("..");
  await expect(hint).toHaveCSS("opacity", "0.75");
  const before = await words();
  await page.keyboard.press("r");
  await expect.poll(words).not.toBe(before);

  await expect(hint).toHaveCSS("opacity", "0", { timeout: 5000 });
  await page.getByRole("button", { name: "Start" }).hover();
  await expect(hint).toHaveCSS("opacity", "0.75");
  await page.getByRole("button", { name: "Start" }).click();
  await page.mouse.move(1, 1);
  const escape = page.getByText("Esc", { exact: true }).locator("..");
  await expect(escape).toHaveCSS("opacity", "0.75");
  await expect(escape).toHaveCSS("opacity", "0", { timeout: 5000 });
});

test("the last round's result fades out before it goes", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/learn");
  await expectBoardReady(page);
  await page.getByRole("button", { name: "Start" }).click();
  await standStill(page);
  const { left } = await boardWords(page);
  await matchWords(page, left[0], partnerOf(left[0]));
  await expect(page.getByText("Matches:").locator("..")).toContainText("1");
  await page.getByRole("button", { name: "Stop" }).click();
  await standStill(page);
  const result = page.getByText("Last round results");
  await expect(result).toBeVisible();
  const duringFade = await page.evaluate(async () => {
    document.querySelector<HTMLElement>("[aria-label='Clear last round results']")!.click();
    await new Promise((resolve) => setTimeout(resolve, 60));
    return document.querySelector("[data-leaves]") !== null;
  });
  expect(duringFade).toBe(true);
  await expect(result).toHaveCount(0);
});

test("a double click on Start only starts", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/learn");
  await expectBoardReady(page);
  await page.getByRole("button", { name: "Start" }).dblclick();
  await standStill(page);
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
});

test("Space starts a round and Escape stops it, but not while something else has the key", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/learn");
  await expectBoardReady(page);
  const counters = page.getByText("Matches:");
  await page.keyboard.press("Space");
  await expect(counters).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(counters).toBeHidden();

  await page.getByRole("button", { name: "Refresh list" }).focus();
  await page.keyboard.press("Space"); // refreshes
  await page.waitForTimeout(200);
  await expect(counters).toBeHidden();
});

for (const theme of ["dark", "light"]) {
  test(`with a mouse, buttons, words and switchers get another background and a teal outline (${theme})`, async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: "color-theme", value: theme, url: baseURL! }]);
    await page.setViewportSize(DESKTOP);
    const look = (target: ReturnType<Page["locator"]>, part?: string) =>
      target.evaluate((el, part) => {
        const { backgroundColor, borderTopColor, boxShadow } = getComputedStyle(el, part);
        return { background: backgroundColor, outline: part ? boxShadow : borderTopColor };
      }, part);
    const hoverBorder = () =>
      page.evaluate(() => {
        const probe = document.body.appendChild(document.createElement("i"));
        probe.style.color = "var(--color-hover-border)";
        const { color } = getComputedStyle(probe);
        probe.remove();
        return color;
      });
    const answers = async (target: ReturnType<Page["locator"]>, part?: string) => {
      await page.mouse.move(1, 500);
      await page.waitForTimeout(350);
      const teal = await hoverBorder();
      const before = await look(target, part);
      expect(before.outline).not.toContain(teal);
      await target.hover();
      await expect.poll(async () => (await look(target, part)).outline).toContain(teal);
      expect((await look(target, part)).background).not.toBe(before.background);
    };
    await page.goto("/learn");
    await expectBoardReady(page);
    await answers(page.getByRole("button", { name: "Refresh list" }));
    // Start has a heavy outline already, which keeps its colour.
    const start = page.getByRole("button", { name: "Start" });
    const atRest = await look(start);
    await start.hover();
    await expect.poll(async () => (await look(start)).background).not.toBe(atRest.background);
    await page.waitForTimeout(350);
    expect((await look(start)).outline).toBe(atRest.outline);
    await answers(page.locator("main [role='radiogroup'] label:not([data-selected])").first(), "::after");
    await page.getByRole("button", { name: "Start" }).click();
    await standStill(page);
    await answers(wordCells(page).first());
    await page.goto("/edit");
    await answers(page.getByRole("button", { name: "Delete", exact: true }).first(), "::after");
    await answers(page.getByRole("button", { name: "Add word pair" }));
  });
}

test("the Delete button pulls apart without a flash, also under the mouse", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/edit");
  const control = page.locator("main li[data-card]").first().locator("div:has(> [data-shortcut='delete'])");
  const button = control.locator("[data-shortcut='delete']");
  await button.hover();
  await page.waitForTimeout(300);
  for (const name of ["Cancel delete", "Delete"]) {
    // How the button looks in each frame from the click on, once the drops are gone. It has to be the same all the time.
    const looks = control.evaluate(async (el) => {
      const button = el.querySelector("[data-shortcut='delete']")!;
      await new Promise((resolve) => button.addEventListener("click", resolve, { once: true }));
      const looks = new Set<string>();
      const start = performance.now();
      while (performance.now() - start < 800) {
        await new Promise(requestAnimationFrame);
        if (performance.now() - start < 60 || el.hasAttribute("data-moving")) continue;
        const own = getComputedStyle(button);
        const hover = getComputedStyle(button, "::after");
        looks.add([own.backgroundColor, own.borderTopColor, own.boxShadow, hover.backgroundColor, hover.boxShadow].join(" | "));
      }
      return [...looks];
    });
    await page.waitForTimeout(100);
    await page.mouse.down();
    await page.mouse.up();
    expect(await looks).toHaveLength(1);
    await expect(control.getByRole("button", { name, exact: true })).toBeVisible();
  }
  // The mouse answers again once it comes back.
  const resting = await button.evaluate((el) => getComputedStyle(el, "::after").boxShadow);
  await page.mouse.move(1, 500);
  await button.hover();
  await expect.poll(() => button.evaluate((el) => getComputedStyle(el, "::after").boxShadow)).not.toBe(resting);
});

test("everything on a card of the Word Editor ends on one line at the right", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  await page.goto("/edit");
  const card = page.locator("main li[data-card]").first();
  await expect(card.getByLabel("Word 1")).toBeVisible();
  const ends = await card.evaluate((el) => {
    const right = (target: Element) => target.getBoundingClientRect().right;
    // The round button has its outline around it, the others inside.
    return [right(el.querySelector("input")!), right(el.querySelector("button[aria-expanded] > svg")!) + 1, right(el.querySelector("[class*=number]")!)];
  });
  for (const end of ends) expect(Math.abs(end - ends[0])).toBeLessThan(0.1);
});

test("Account and Settings keep a width that's easy to read", async ({ page }) => {
  await page.setViewportSize(DESKTOP);
  for (const path of ["/account", "/settings"]) {
    await page.goto(path);
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toBeVisible();
    expect((await title.boundingBox())!.width).toBeLessThanOrEqual(620);
  }
});

test("the browser's own bar takes the colour of the chosen theme, not the device's", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  const colour = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((m) => !m.media || matchMedia(m.media).matches)
          ?.content,
    );
  await page.goto("/settings");
  expect(await colour()).toBe("#072427"); // dark is the default
  await page.getByText("Light", { exact: true }).click();
  await expect.poll(colour).toBe("#e0f3f5");
  await page.reload();
  expect(await colour()).toBe("#e0f3f5");
});

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the home page has no tabs, and its demo plays emojis or the words of a topic", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect(tabs(page)).toHaveCount(0);

    const demo = page.getByRole("region", { name: "Try it here" });
    const cells = demo.locator("button[aria-pressed]");
    const size = () => cells.first().locator("span").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    await expect(cells).toHaveCount(10);
    await expect(demo.getByRole("radio", { name: "Emoji" })).toBeChecked();
    await expect.poll(size).toBe(32); // once the board is dealt

    // Five of a topic's ten pairs are dealt, so one of any six is always there.
    for (const [topic, words] of [["German", /Käse|Löffel|Hund|Baum|Wasser|Brot/], ["Capitals", /France|Japan|Italy|Spain|Egypt|Peru/], ["Science", /Gold|Iron|Silver|Water|Salt|Lead/]] as const) {
      await demo.getByText(topic, { exact: true }).click();
      await expect(demo.getByRole("radio", { name: topic })).toBeChecked();
      await expect(cells.filter({ hasText: words }).first()).toBeVisible();
      await expect(cells).toHaveCount(10);
      await expect.poll(size).toBeLessThan(20); // once the last word has faded out
    }
    // A whole round can be won, and the next one comes.
    const pairs: Record<string, string> = { Water: "H₂O", Gold: "Au", Iron: "Fe", Silver: "Ag", Salt: "NaCl", Oxygen: "O₂", Copper: "Cu", Sodium: "Na", Helium: "He", Lead: "Pb" };
    await page.waitForTimeout(300);
    const left = (await cells.allInnerTexts()).slice(0, 5).map((word) => word.trim());
    for (const word of left) {
      await cells.filter({ hasText: new RegExp(`^${word}$`) }).click();
      await cells.filter({ hasText: new RegExp(`^${pairs[word]}$`) }).click();
    }
    await expect.poll(async () => (await cells.evaluateAll((all) => all.map((cell) => cell.getAttribute("aria-label")))).join()).not.toContain("matched");
  });

  test("everything on the home page starts at the left of its card", async ({ page }) => {
    for (const width of [390, 800, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Practice with your own words" })).toBeVisible();
      const aligned = await page.locator("main h1, main h2, main h1 + p, main h2 + p").evaluateAll((all) => all.map((el) => getComputedStyle(el).textAlign));
      expect(new Set(aligned), `${width}px`).toEqual(new Set(["start"]));
      expect(await sideways(page)).toBeLessThanOrEqual(0);
    }
  });

  test("under the hero come the features, the way in, and one row with 'free' and the donations; the footer is short", async ({ page }) => {
    for (const viewport of [DESKTOP, PHONE]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      const place = async (name: string) => (await page.getByRole("heading", { name }).boundingBox())!;
      const [feature, wayIn, free] = [await place("Set your pace"), await place("Practice with your own words"), await place("Free, with no ads")];
      expect(wayIn.y).toBeGreaterThan(feature.y);
      expect(free.y).toBeGreaterThan(wayIn.y);
      const donate = (await page.getByText("If you enjoy Pair Learner").boundingBox())!;
      if (viewport === DESKTOP) {
        expect(donate.x).toBeGreaterThan(free.x + free.width);
        expect(donate.y).toBeLessThan(free.y + 60);
      } else expect(donate.y).toBeGreaterThan(free.y);
      await expect(page.getByRole("link", { name: "PayPal" })).toHaveAttribute("href", /paypal/);
      await expect(page.getByRole("link", { name: "Ko-Fi" })).toHaveAttribute("href", /ko-fi/);

      const footer = page.locator("footer");
      await expect(footer.getByRole("link", { name: "Support", exact: true })).toBeVisible();
      await expect(footer).not.toContainText("@");
      await expect(footer).not.toContainText("donation");
    }
    await page.goto("/support"); // where the address is now
    await expect(page.getByRole("link", { name: /@gmail\.com/ })).toBeVisible();
  });

  test("the headline is always two lines, also with a wider font, and the demo starts with its switch", async ({ page }) => {
    await page.goto("/");
    for (const font of ["", "Inter, Verdana, sans-serif"]) {
      if (font) await page.addStyleTag({ content: `body { font-family: ${font} !important }` });
      for (const width of [320, 390, 679, 800, 1000, 1100, 1280, 1440, 2200]) {
        await page.setViewportSize({ width, height: 900 });
        const { lines, fits } = await page.locator("h1").evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const tops = [...range.getClientRects()].filter((rect) => rect.width > 1).map((rect) => Math.round(rect.bottom / 12));
          return { lines: new Set(tops).size, fits: range.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1 };
        });
        expect(lines, `${width}px ${font}`).toBe(2);
        expect(fits, `${width}px ${font}`).toBe(true);
      }
    }
    const demo = page.getByRole("region", { name: "Try it here" });
    await expect(demo.getByRole("heading")).toHaveCount(0);
    const [top, choice] = [(await demo.boundingBox())!, (await demo.getByRole("radiogroup").boundingBox())!];
    expect(choice.y - top.y).toBeLessThan(25);
  });

  test("the headline's underline is behind its letters, and endless mode has a row of its own under the board", async ({ page }) => {
    for (const viewport of [DESKTOP, PHONE]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      const layer = await page.locator("h1 span span").evaluate((el) => getComputedStyle(el, "::after").zIndex);
      expect(Number(layer)).toBeLessThan(0);
      const demo = page.getByRole("region", { name: "Try it here" });
      const boxOf = async (name: "span" | "div") => (await demo.locator("label", { hasText: "Endless mode" }).locator(name).first().boundingBox())!;
      const [label, toggle] = [await boxOf("span"), await boxOf("div")];
      const cells = demo.locator("button[aria-pressed]");
      const [first, last] = [(await cells.first().boundingBox())!, (await cells.last().boundingBox())!];
      expect(label.y).toBeGreaterThan(last.y + last.height);
      expect(label.x).toBeCloseTo(first.x, 0);
      expect(toggle.x + toggle.width).toBeCloseTo(last.x + last.width, 0);
    }
  });

  test("a feature card's picture plays when it's seen, and again under the mouse", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    const card = page.locator("main li", { hasText: "Build your collection" });
    const plays = async () => Number(await card.getAttribute("data-plays"));
    expect(await plays()).toBe(0);
    await card.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 300);
    await expect.poll(plays).toBe(1);
    await page.waitForTimeout(1500);
    const rows = card.locator("svg > g");
    for (const row of await rows.all()) await expect(row).toHaveCSS("opacity", "1");
    await card.hover();
    await expect.poll(plays).toBe(2);
    await page.waitForTimeout(100);
    expect(await rows.first().evaluate((el) => el.getAnimations().length)).toBe(1);
    await expect(card.locator("svg")).toHaveCSS("overflow", "visible"); // or the top row would be cut off
    await expect(rows.last()).toHaveCSS("opacity", "1"); // it moves, it doesn't vanish again
  });

  test("the feature cards' pictures are at least twice as large on a wide screen", async ({ page }) => {
    // (Not a star of the demo: the word buttons carry theirs, hidden until a match.)
    const picture = page.locator("main li", { hasText: "Build your collection" }).locator("svg").first();
    await page.setViewportSize(PHONE);
    await page.goto("/");
    // Each play draws a new picture, so there may be none to measure for an instant.
    const width = async () => (await picture.boundingBox())?.width ?? 0;
    await expect.poll(width).toBeGreaterThan(0);
    const small = await width();
    await page.setViewportSize(DESKTOP);
    await expect.poll(width).toBeGreaterThanOrEqual(small * 2);
  });

  test("on a laptop the first screen says what this is, has a way in, and the demo beside it", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    const title = page.getByRole("heading", { level: 1 });
    const demo = page.getByRole("region", { name: "Try it here" });
    await expect(page.getByText("Make your own word pairs")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Start now" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Take the tour first" })).toBeInViewport({ ratio: 1 });
    await expect(demo.locator("button[aria-pressed]").last()).toBeInViewport({ ratio: 1 });
    // The way in is the largest button there: as wide as its side of the panel.
    const wayIn = (await page.getByRole("button", { name: "Start now" }).boundingBox())!;
    expect(wayIn.width).toBeGreaterThan(450);
    expect(wayIn.height).toBeGreaterThanOrEqual(64);
    expect((await demo.boundingBox())!.x).toBeGreaterThan((await title.boundingBox())!.x + 300);
  });

  test("every way in opens the same sign-in panel, in the middle of the window and over everything", async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await page.goto("/");
    const panel = page.getByRole("dialog", { name: "Sign in or register" });
    const ways = page.getByRole("button", { name: /^Sign in/ });
    await expect(ways).toHaveCount(2); // the header, and the card of "Cloud sync"
    const places: object[] = [];
    for (const way of await ways.all()) {
      await way.click();
      await expect(panel).toBeVisible();
      let last = "";
      await expect
        .poll(async () => {
          const now = JSON.stringify(await panel.boundingBox());
          const stands = now === last;
          last = now;
          return stands;
        }, { intervals: [300] })
        .toBe(true);
      const { x, y, width, height } = (await panel.boundingBox())!;
      expect(Math.abs(x + width / 2 - DESKTOP.width / 2)).toBeLessThan(2);
      expect(height).toBeGreaterThan(500);
      places.push({ x, y, width, height });
      await panel.getByRole("textbox", { name: "Email" }).fill("a@b.cd"); // nothing lies over it
      await panel.getByRole("button", { name: "Cancel" }).click();
      await expect(panel).toBeHidden();
    }
    expect(new Set(places.map((place) => JSON.stringify(place))).size).toBe(1);
  });

  test("the sign-in panel takes the focus without being scrolled into view, which in Safari moved it while it slid up", async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.goto("/");
    await page.evaluate(() => {
      const focus = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function (options) {
        if (this.getAttribute("role") === "dialog") document.body.dataset.still = String(options?.preventScroll);
        focus.call(this, options);
      };
    });
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeFocused();
    await expect(page.locator("body")).toHaveAttribute("data-still", "true");
  });

  test("the sign-in panel closes with Cancel and with Escape", async ({ page }) => {
    await page.goto("/");
    const panel = page.getByRole("dialog", { name: "Sign in or register" });
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(panel).toBeVisible();
    await panel.getByRole("button", { name: "Cancel" }).click();
    await expect(panel).toBeHidden();
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });
});

/** Starts a round with eight rows, on the test account's pairs but with other words. Nothing is written. */
async function startEightRows(page: Page, words?: [string, string]) {
  if (words)
    await page.route(/rest\/v1\/word-pairs/, async (route) => {
      if (route.request().method() !== "GET") return route.continue();
      const response = await route.fetch();
      const pairs = (await response.json()) as object[];
      await route.fulfill({ response, json: pairs.map((pair, i) => ({ ...pair, word1: `${words[0]}${i}`, word2: `${words[1]}${i}` })) });
    });
  await page.goto("/learn");
  await expect(wordCells(page).first()).toBeVisible();
  await page.getByRole("radio", { name: "8", exact: true }).check();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.waitForTimeout(500); // the words and the button have glided to their places
}

const stop = async (page: Page) => (await page.getByRole("button", { name: "Stop" }).boundingBox())!;

test("eight rows fit a small laptop's window and an iPhone with Safari's own bars", async ({ page }) => {
  await startEightRows(page);
  for (const viewport of [{ width: 1366, height: 650 }, { width: 1280, height: 720 }, { width: 390, height: 664 }, { width: 375, height: 667 }]) {
    await page.setViewportSize(viewport);
    expect(await overflow(page), `${viewport.width}x${viewport.height}`).toBeLessThanOrEqual(0);
    const { y, height } = await stop(page);
    expect(y + height).toBeLessThanOrEqual(viewport.height);
    expect((await box(page)).height).toBeGreaterThanOrEqual(41); // plus the 3px edge: 44, large enough for a thumb
  }
});

test("long words push Stop down instead of ending up under it", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await startEightRows(page, ["to look forward to something nice", "sich auf etwas Schönes wirklich fr"]);
  for (const width of [320, 375, 390]) {
    await page.setViewportSize({ width, height: 667 });
    const last = await box(page, 7);
    const { y, height } = await stop(page);
    expect(y - (last.y + last.height), `${width}px`).toBeGreaterThan(20);
    // And all of Stop can be reached.
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThanOrEqual(y + height + (await page.evaluate(() => scrollY)));
  }
});

test("the header lines up with the page below it, also between a tablet and a laptop", async ({ page }) => {
  await page.goto("/learn");
  for (const width of [700, 844, 950, 1000, 1180, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const left = async (name: string) => (await page.getByText(name, { exact: true }).first().boundingBox())!.x;
    const title = (await page.getByRole("heading", { level: 1 }).boundingBox())!.x;
    expect(Math.abs((await left("Pair Learner")) - title), `${width}px`).toBeLessThanOrEqual(1);
  }
});

/** What's being animated in a way Safari does on a layer of its own. It puts such a layer on other pixels than the rest of
 * the page, so the part, and whatever it overlaps, jumps by a pixel as the animation starts and ends. Shapes inside an svg
 * are drawn with the svg, without a layer. */
const layered = (card: Locator) =>
  card.evaluate((el) =>
    el.getAnimations({ subtree: true }).flatMap((animation) => {
      const effect = animation.effect as KeyframeEffect;
      if (effect.target instanceof SVGElement && !(effect.target instanceof SVGSVGElement)) return [];
      const names = effect.getKeyframes().flatMap((frame) => Object.keys(frame));
      return names.filter((name) => ["opacity", "transform", "scale", "translate", "rotate", "filter"].includes(name));
    }),
  );

test("deleting and tagging a pair animate without layers, which jump in Safari", async ({ page }) => {
  const { supabase, userId } = await testAccountClient();
  const name = `${E2E_PREFIX}still`;
  await supabase.from("tags").insert({ name, user_id: userId });
  try {
    await page.setViewportSize(PHONE);
    await page.goto("/edit");
    const card = page.locator("main li").filter({ has: page.locator('input[id^="word1-"]') }).first();
    await expect(card).toBeVisible();

    // Straight after each click, while it's moving.
    const during = async (button: Locator) => {
      await button.evaluate((el: HTMLElement) => el.click());
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      return layered(card);
    };
    expect(await during(card.getByRole("button", { name: "Delete", exact: true }))).toEqual([]);
    await page.waitForTimeout(500);
    expect(await during(card.getByRole("button", { name: "Cancel delete" }))).toEqual([]);

    await card.getByRole("button", { name: /^Tags:/ }).click();
    await page.waitForTimeout(400);
    const box = card.getByRole("checkbox", { name });
    expect(await during(box)).toEqual([]);
    await expect(card.getByText(name).first()).toBeVisible();
    await page.waitForTimeout(400);
    expect(await during(box)).toEqual([]);
    await expect(card.getByText("No tags")).toBeVisible();
    await page.waitForTimeout(500); // saved
  } finally {
    await cleanupE2EData(supabase);
  }
});

test("\"Delete\" travels inside its pill, and shows only once that has come out", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/edit");
  const card = page.locator("main li").filter({ has: page.locator('input[id^="word1-"]') }).first();
  await expect(card).toBeVisible();

  // Where the pill and the word are, and how solid the word is, at every frame from the click on.
  const watch = (name: string) =>
    card.getByRole("button", { name, exact: true }).evaluate(async (button: HTMLElement) => {
      const control = button.parentElement!;
      const pill = control.querySelector('[data-layer="outline"] span:last-child')!;
      const word = [...control.querySelectorAll("span")].find((el) => el.textContent === "Delete")!;
      const start = control.getBoundingClientRect().left;
      const frames: { pill: number; word: number; alpha: number; isShown: boolean }[] = [];
      button.click();
      for (const end = performance.now() + 450; performance.now() < end; ) {
        await new Promise(requestAnimationFrame);
        const { color, visibility } = getComputedStyle(word);
        const alpha = color.match(/(?:,|\/)\s*([\d.]+)\)$/);
        frames.push({
          pill: pill.getBoundingClientRect().left - start,
          word: word.getBoundingClientRect().left - start,
          alpha: color.startsWith("rgba") || color.includes("/") ? Number(alpha![1]) : 1,
          isShown: visibility === "visible",
        });
      }
      return frames;
    });

  const opening = await watch("Delete");
  expect(opening.some(({ word }) => word > 2 && word < 70), "seen on its way").toBe(true);
  for (const { pill, word, alpha } of opening) {
    expect(Math.abs(word - pill)).toBeLessThanOrEqual(1);
    if (pill < 20) expect(alpha).toBeLessThan(0.1);
  }
  expect(opening.at(-1)).toMatchObject({ alpha: 1, isShown: true });
  expect(opening.at(-1)!.word).toBeCloseTo(72, 0);

  const closing = await watch("Cancel delete");
  for (const { pill, word } of closing) expect(Math.abs(word - pill)).toBeLessThanOrEqual(1);
  expect(closing.at(-1)).toMatchObject({ alpha: 0, isShown: false });

  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const { word, alpha } of (await watch("Delete")).slice(1)) expect([word, alpha]).toEqual([72, 1]);
});

test("names in a list of tags make room for the ticks only while there is one", async ({ page }) => {
  const { supabase, userId } = await testAccountClient();
  const names = ["a", "b"].map((letter) => `${E2E_PREFIX}room-${letter}`);
  await supabase.from("tags").insert(names.map((name) => ({ name, user_id: userId })));
  try {
    await page.setViewportSize(PHONE);
    await page.goto("/edit");
    const card = page.locator("main li").filter({ has: page.locator('input[id^="word1-"]') }).first();
    await card.getByRole("button", { name: /^Tags:/ }).click();
    const boxes = names.map((name) => card.getByRole("checkbox", { name }));
    await page.waitForTimeout(400); // open

    // How far each name is from the left end of its row, at every frame after a click.
    const insets = (box: Locator, isClicked = true) =>
      box.evaluate(async (input: HTMLElement, isClicked) => {
        const rows = [...input.closest('[role="group"]')!.querySelectorAll("label")];
        const seen: number[][] = [];
        if (isClicked) input.click();
        for (const end = performance.now() + 450; performance.now() < end; ) {
          await new Promise(requestAnimationFrame);
          seen.push(rows.map((row) => row.querySelector("span")!.getBoundingClientRect().left - row.getBoundingClientRect().left));
        }
        return seen;
      }, isClicked);

    expect((await insets(boxes[0], false)).at(-1)).toEqual([16, 16]);
    const first = await insets(boxes[0]);
    expect(first.some(([left]) => left > 17 && left < 43), "slides").toBe(true);
    expect(first.at(-1)).toEqual([44, 44]);
    for (const frame of await insets(boxes[1])) expect(frame).toEqual([44, 44]); // a second tick moves nothing
    for (const frame of await insets(boxes[0])) expect(frame).toEqual([44, 44]);
    expect((await insets(boxes[1])).at(-1)).toEqual([16, 16]);

    await page.emulateMedia({ reducedMotion: "reduce" });
    const still = await insets(boxes[0]);
    expect(still.every(([left]) => left === 16 || left === 44), "jumps with reduced motion").toBe(true);
    expect(still.at(-1)).toEqual([44, 44]);
    await insets(boxes[0]);
    await page.waitForTimeout(500); // saved
  } finally {
    await cleanupE2EData(supabase);
  }
});

test("a selected card's highlight is inside the card, where nothing can cut it off", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/edit");
  await page.getByRole("button", { name: "Select multiple" }).click();
  const button = page.getByRole("button", { name: /^Select .+, / }).first();
  await button.click();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(button).toHaveCSS("box-shadow", /inset/);
  // Whatever is drawn around a card, such as the keyboard's highlight, has the page's margin to itself.
  const room = await page.locator("main ul").first().evaluate((list) => {
    let clips: Element | null = list;
    while (clips && getComputedStyle(clips).overflowX !== "clip") clips = clips.parentElement;
    return list.getBoundingClientRect().left - clips!.getBoundingClientRect().left;
  });
  expect(room).toBeGreaterThanOrEqual(16);
});

test("the theme's selector slides like the others, though everything else changes at once", async ({ page }) => {
  await page.goto("/settings");
  // The fill is the switch's only hidden span (inside the row that can scroll, since 2026-12-19).
  const fill = page.getByRole("radiogroup", { name: "Theme" }).locator("span[aria-hidden='true']").first();
  const left = () => fill.evaluate((el) => el.getBoundingClientRect().left);
  const start = await left();
  // Every position it's drawn at, from the click on.
  const positions = await fill.evaluate(async (el) => {
    const seen = new Set<number>();
    const label = [...document.querySelectorAll("label")].find((l) => l.textContent === "Light")!;
    label.click();
    for (let end = performance.now() + 500; performance.now() < end; ) {
      await new Promise(requestAnimationFrame);
      seen.add(Math.round(el.getBoundingClientRect().left));
    }
    return seen.size;
  });
  expect(positions).toBeGreaterThan(5);
  expect(await left()).toBeLessThan(start);
});

/** Every place something is drawn at, frame by frame, from pressing a button on. */
const placesAfter = (button: Locator, target: Locator, side: "top" | "left") =>
  target.evaluateHandle((el) => el).then(async (handle) =>
    button.evaluate(
      async (pressed: HTMLElement, { el, side }) => {
        const places: number[] = [];
        pressed.click();
        for (const end = performance.now() + 700; performance.now() < end; ) {
          await new Promise(requestAnimationFrame);
          const place = Math.round((el as Element).getBoundingClientRect()[side]);
          if (place !== places.at(-1)) places.push(place);
        }
        return places;
      },
      { el: handle, side },
    ),
  );

test("the cards below a deleted pair glide up, and down again when it comes back", async ({ page }) => {
  const { supabase, userId } = await testAccountClient();
  await supabase.from("word-pairs").insert({ word1: `${E2E_PREFIX}glide`, word2: "x", tag_ids: [], user_id: userId });
  try {
    await page.setViewportSize(PHONE);
    await page.goto("/edit");
    const cards = page.locator("main li[data-card]");
    await expect(cards.first().getByLabel("Word 1")).toHaveValue(`${E2E_PREFIX}glide`);
    const below = cards.nth(1);
    await cards.first().getByRole("button", { name: "Delete", exact: true }).click();
    await page.waitForTimeout(400);
    const up = await placesAfter(cards.first().getByRole("button", { name: "Confirm delete" }), below, "top");
    expect(up.length).toBeGreaterThan(5);
    expect(up.at(-1)).toBeLessThan(up[0] - 200);
    const down = await placesAfter(page.getByRole("button", { name: "Undo" }), page.locator("main li[data-card]").first(), "top");
    expect(down.length).toBeGreaterThan(5);
    await expect(cards.first().getByLabel("Word 1")).toHaveValue(`${E2E_PREFIX}glide`);
  } finally {
    await cleanupE2EData(supabase);
  }
});

test("a tapped tab answers at once, and turns into a spinner only when its page takes a while", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/learn");
  await expectBoardReady(page);
  let open = () => {};
  const held = new Promise<void>((resolve) => (open = resolve));
  await page.route(/\/settings/, async (route) => {
    await held;
    await route.continue();
  });
  const settings = tabs(page).getByRole("link", { name: "Settings" });
  const spinner = settings.locator("[data-spinner]");
  await settings.click({ noWaitAfter: true });
  await expect(settings).toHaveAttribute("data-here", "true", { timeout: 300 });
  await expect(tabs(page).locator("[data-here]")).toHaveCount(1);
  await expect(settings).not.toHaveAttribute("aria-current", "page"); // it isn't there yet
  await expect(spinner).toHaveCSS("opacity", "1");
  open();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(settings).toHaveAttribute("aria-current", "page");
  await expect(spinner).toHaveCSS("opacity", "0");
});

test("Learn is there at once while the words are loading, and nothing moves when they come", async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.goto("/learn"); // once before, so it knows whether there are tags
  await expectBoardReady(page);
  let open = () => {};
  const held = new Promise<void>((resolve) => (open = resolve));
  await page.route(/rest\/v1\/word-pairs/, async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  const start = page.getByRole("button", { name: /^Start/ });
  await expect(page.getByRole("heading", { name: "Learn", level: 1 })).toBeVisible();
  await expect(start).toBeDisabled();
  const all = page.locator("main button[aria-pressed]"); // the placeholders, and later the words
  await expect(all).toHaveCount(10);
  await expect(wordCells(page)).toHaveCount(0);
  const places = async () => [await start.boundingBox(), await all.first().boundingBox(), await all.last().boundingBox()];
  const before = await places();
  open();
  await expect(start).toBeEnabled();
  await expectBoardReady(page);
  await page.waitForTimeout(300);
  expect(await places()).toEqual(before);
});
