import { expect, test, type Locator, type Page } from "@playwright/test";

// The switches (the home demo's topics, the theme in Settings, the sign-in panel's tabs, Words and Tags): every word has
// room beside it, in every language and at every width. Where four equal segments can't give it that, they get as wide as
// the longest word needs and the row scrolls, faded at a side with more (owner's choice, 2026-12-19: before, long words
// such as "Hoofdsteden Wetenschap" ran into each other on a phone, and "Automatycznie" was cut off).

/** The least room between a word and the edge of its segment's fill (which is 3px inside the segment). */
const ROOM = 9;

test.use({ storageState: { cookies: [], origins: [] } });

const LANGS = ["", "de", "es", "fr", "it", "nl", "pl", "pt-br", "tr", "uk", "ja", "ko"];

/** For each option: where its word is and where its segment is, in the window. */
const measure = (group: Locator) =>
  group.evaluate((el) =>
    [...el.querySelectorAll<HTMLElement>("[role=radio], label, [role=tab]")]
      .filter((option) => !option.parentElement?.closest("label"))
      .map((option) => {
        const text = [...option.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim())!;
        const range = document.createRange();
        range.selectNodeContents(text);
        const word = range.getBoundingClientRect();
        const box = option.getBoundingClientRect();
        return { name: text.textContent!.trim(), wordLeft: word.left, wordRight: word.right, left: box.left, right: box.right };
      }),
  );

async function expectRoomBesideEveryWord(group: Locator, where: string) {
  const options = await measure(group);
  for (const o of options) {
    expect(o.wordLeft - o.left, `${where} ${o.name} left`).toBeGreaterThanOrEqual(3 + ROOM - 0.5);
    expect(o.right - o.wordRight, `${where} ${o.name} right`).toBeGreaterThanOrEqual(3 + ROOM - 0.5);
  }
}

/** Segments in a row that scrolls: a short word's as wide as an equal share of the switch, so it has the same pill as when
 * everything fits (owner, 2026-12-19: one that just hugged its word looked tiny); a long word's just its word with its room
 * (equal segments as wide as the longest word put a lot of room between two short words). */
async function expectSegmentsByWord(group: Locator, where: string) {
  const share = (await group.boundingBox())!.width / 4;
  for (const o of await measure(group)) {
    const needs = o.wordRight - o.wordLeft + 2 * (3 + ROOM);
    expect(o.right - o.left, `${where} ${o.name}`).toBeCloseTo(Math.max(share, needs), 0);
  }
}

const demoSwitch = (page: Page) => page.getByRole("radiogroup", { name: /./ }).first();

const scrollState = (group: Locator) =>
  group.evaluate((el) => {
    const track = el.closest("[data-look]")!;
    const scroller = [...track.querySelectorAll<HTMLElement>("*")].find((e) => getComputedStyle(e).overflowX === "auto") ?? null;
    return {
      scrolls: track.hasAttribute("data-scrolls"),
      left: track.hasAttribute("data-more-left"),
      right: track.hasAttribute("data-more-right"),
      hidden: scroller ? scroller.scrollWidth - scroller.clientWidth : 0,
    };
  });

for (const width of [320, 375, 390]) {
  test(`at ${width}px every word of the home demo's switch has room beside it, in every language`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of LANGS) {
      await page.goto(`/${lang}`);
      const group = demoSwitch(page);
      await expect(group).toBeVisible();
      await expectRoomBesideEveryWord(group, `${lang || "en"} ${width}`);
      // What's out of view can be reached: the last topic comes into view when it's chosen.
      const options = group.locator("label");
      await options.last().click();
      await expect(options.last().locator("input")).toBeChecked();
      await page.waitForTimeout(500);
      const last = await options.last().boundingBox();
      const track = await group.boundingBox();
      expect(last!.x + last!.width, `${lang || "en"} ${width}`).toBeLessThanOrEqual(track!.x + track!.width + 0.5);
      expect(last!.x, `${lang || "en"} ${width}`).toBeGreaterThanOrEqual(track!.x - 0.5);
    }
  });
}

test("in a row that scrolls, a short word has an equal share and a long one its room, also scrolled to an end", async ({ page }) => {
  // Wide enough, a long word takes what it needs and the short ones keep their share, so Dutch fits without scrolling.
  await page.setViewportSize({ width: 520, height: 800 });
  await page.goto("/nl");
  await expect.poll(async () => (await scrollState(demoSwitch(page))).scrolls).toBe(false);
  await expectRoomBesideEveryWord(demoSwitch(page), "nl 520");

  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/nl");
    const group = demoSwitch(page);
    await expect.poll(async () => (await scrollState(group)).scrolls).toBe(true);
    await expectSegmentsByWord(group, `nl ${width}`);
    await group.getByText("Wetenschap").click();
    await page.waitForTimeout(600);
    await expectSegmentsByWord(group, `nl ${width} at the end`);
    // The fill is under the chosen word, as wide as its segment.
    const [fill, chosen] = await group.evaluate((el) => [el.querySelector("span[aria-hidden='true']")!, el.querySelector("[data-selected]")!].map((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, width: r.width };
    }));
    expect(fill.left, `nl ${width}`).toBeCloseTo(chosen.left, 0);
    expect(fill.width, `nl ${width}`).toBeCloseTo(chosen.width, 0);
  }
});

// Owner, 2026-12-19: a word tapped near an edge stayed there, and nothing showed that there was more beyond it.
test("a tapped word in a row that scrolls comes to the middle, as far as the row goes", async ({ page }) => {
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/nl");
    const group = demoSwitch(page);
    await expect.poll(async () => (await scrollState(group)).scrolls).toBe(true);
    // Where the row is, and where it would be with the tapped word in the middle (or at an end of the row).
    const place = (word: string) =>
      group.evaluate((el, word) => {
        const option = [...el.querySelectorAll<HTMLElement>("label")].find((l) => l.textContent?.trim() === word)!;
        const lane = [...el.querySelectorAll<HTMLElement>("*")].find((e) => getComputedStyle(e).overflowX === "auto")!;
        const most = lane.scrollWidth - lane.clientWidth;
        const middle = option.offsetLeft - (lane.clientWidth - option.offsetWidth) / 2;
        return { at: lane.scrollLeft, wanted: Math.max(0, Math.min(middle, most)) };
      }, word);
    for (const word of ["Duits", "Hoofdsteden", "Emoji", "Hoofdsteden", "Wetenschap", "Duits"]) {
      await group.getByText(word, { exact: true }).click();
      await page.waitForTimeout(700);
      const { at, wanted } = await place(word);
      expect(at, `${width}px ${word}`).toBeCloseTo(wanted, -0.5);
    }
    // The third of four in the middle: the fourth shows beside it, and the row fades there.
    await group.getByText("Hoofdsteden").click();
    await page.waitForTimeout(700);
    expect((await scrollState(group)).right, `${width}px`).toBe(true);
  }
});

test("a switch that scrolls fades only on a side where there's more, and the chosen word comes into view", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/nl");
  const group = demoSwitch(page);
  expect(await scrollState(group)).toMatchObject({ scrolls: true, left: false, right: true });
  await group.getByText("Wetenschap").click();
  await page.waitForTimeout(600);
  expect(await scrollState(group)).toMatchObject({ scrolls: true, left: true, right: false });
  await group.getByText("Emoji").click();
  await page.waitForTimeout(600);
  expect(await scrollState(group)).toMatchObject({ scrolls: true, left: false, right: true });
});

test("where the words fit, a switch is as before: four equal parts of its width, nothing scrolls or fades", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const lang of ["", "de", "nl"]) {
    await page.goto(`/${lang}`);
    const group = demoSwitch(page);
    expect(await scrollState(group), lang).toEqual({ scrolls: false, left: false, right: false, hidden: 0 });
    const options = await measure(group);
    const box = (await group.boundingBox())!;
    for (const o of options) expect(o.right - o.left, `${lang} ${o.name}`).toBeCloseTo(box.width / 4, 0);
  }
});

test("the theme in Settings has room beside every word, also in Polish on a small phone", async ({ page }) => {
  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of LANGS) {
      await page.goto(`/${lang ? lang + "/" : ""}settings`);
      await expectRoomBesideEveryWord(page.getByRole("radiogroup").first(), `${lang || "en"} ${width} theme`);
    }
  }
});

test("the sign-in panel's tabs have room beside every word", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  for (const lang of LANGS) {
    await page.goto(`/${lang}`);
    // The sign-in button is the header's only one with a word on it.
    await page.getByRole("banner").getByRole("button").filter({ hasText: /\S/ }).click();
    const tabs = page.getByRole("dialog").getByRole("tablist");
    await expect(tabs).toBeVisible();
    await expectRoomBesideEveryWord(tabs, `${lang || "en"} sign-in`);
    await page.keyboard.press("Escape");
  }
});


// Owner's choice, 2026-12-19: words are 15px, and a switch whose words don't fit gets smaller words, down to 13px, before it
// scrolls. All words of one switch have one size.
const labelSizes = (group: Locator) =>
  group.evaluate((el) => [...el.querySelectorAll<HTMLElement>("[data-option]")].map((o) => parseFloat(getComputedStyle(o).fontSize)));

test("a switch whose words don't fit at 15px gets smaller words, down to 13px, before it scrolls", async ({ page }) => {
  // English at 375px: fits at a size between 13 and 15, so nothing scrolls.
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  let group = demoSwitch(page);
  await expect.poll(async () => (await scrollState(group)).scrolls).toBe(false);
  let sizes = await labelSizes(group);
  expect(new Set(sizes).size).toBe(1);
  expect(sizes[0]).toBeGreaterThanOrEqual(13);
  expect(sizes[0]).toBeLessThan(15);
  await expectRoomBesideEveryWord(group, "en 375");

  // Dutch at 375px: doesn't fit even at 13px, so 13px and it scrolls.
  await page.goto("/nl");
  group = demoSwitch(page);
  await expect.poll(async () => (await scrollState(group)).scrolls).toBe(true);
  sizes = await labelSizes(group);
  expect(sizes.every((size) => size === 13)).toBe(true);
  await expectRoomBesideEveryWord(group, "nl 375");

  // Where the words fit at 15px, they stay 15px: the same English page on a wide window, and the theme on a phone.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/");
  expect(await labelSizes(demoSwitch(page))).toEqual([15, 15, 15, 15]);
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/settings");
  expect(await labelSizes(page.getByRole("radiogroup").first())).toEqual([15, 15, 15]);

  // And it follows the window: wide again, 15px again.
  await page.goto("/");
  group = demoSwitch(page);
  await expect.poll(async () => (await labelSizes(group))[0]).toBeLessThan(15);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(async () => (await labelSizes(group))[0]).toBe(15);
});

// Owner, 2026-12-19: on a reload the words of the home demo's switch changed size a moment after the page showed, when the
// scripts had come and measured them. A script in the page lays the switch out before it's first drawn.
test("a switch is laid out before the site's scripts run, as it is after", async ({ page }) => {
  const layout = (group: Locator) =>
    group.evaluate((el) => {
      const options = [...el.querySelectorAll<HTMLElement>("[data-option]")];
      const fill = el.querySelector<HTMLElement>("span[aria-hidden='true']")!.getBoundingClientRect();
      const lane = [...el.querySelectorAll<HTMLElement>("*")].find((e) => e.scrollWidth > e.clientWidth + 1 || e === el.firstElementChild)!;
      return {
        sizes: options.map((o) => getComputedStyle(o).fontSize),
        scrolls: el.hasAttribute("data-scrolls"),
        right: el.hasAttribute("data-more-right"),
        left: el.hasAttribute("data-more-left"),
        scrollLeft: Math.round(lane.scrollLeft),
        fill: [Math.round(fill.left), Math.round(fill.width)],
      };
    });
  for (const [path, width] of [["/", 375], ["/nl", 375], ["/de", 393], ["/pl/settings", 320], ["/settings", 390]] as const) {
    await page.setViewportSize({ width, height: 800 });
    // The theme Dark (the last one) is chosen in Settings, so a scrolling one opens scrolled.
    await page.route(/_next\/static\/.*\.js/, (route) => route.abort());
    await page.goto(path);
    const before = await layout(page.getByRole("radiogroup").first());
    await page.unrouteAll();
    await page.goto(path);
    await page.waitForTimeout(800);
    const after = await layout(page.getByRole("radiogroup").first());
    expect(before, `${path} ${width}px`).toEqual(after);
  }
});
