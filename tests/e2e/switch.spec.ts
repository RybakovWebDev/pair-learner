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

/** Room beside every word in a row that scrolls: all the same, so neighbouring words are as far apart everywhere (2026-12-19:
 * equal segments put a lot of room between two short words when the row was scrolled to its end). */
async function expectEvenRoom(group: Locator, where: string) {
  for (const o of await measure(group)) {
    expect(o.wordLeft - o.left, `${where} ${o.name} left`).toBeCloseTo(3 + ROOM, 0);
    expect(o.right - o.wordRight, `${where} ${o.name} right`).toBeCloseTo(3 + ROOM, 0);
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

test("in a row that scrolls, every word has the same room beside it, also scrolled to an end", async ({ page }) => {
  // Wider, a long word takes what it needs and the others share the rest, so Dutch fits without scrolling.
  await page.setViewportSize({ width: 440, height: 800 });
  await page.goto("/nl");
  await expect.poll(async () => (await scrollState(demoSwitch(page))).scrolls).toBe(false);
  await expectRoomBesideEveryWord(demoSwitch(page), "nl 440");

  for (const width of [320, 375]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/nl");
    const group = demoSwitch(page);
    await expect.poll(async () => (await scrollState(group)).scrolls).toBe(true);
    await expectEvenRoom(group, `nl ${width}`);
    await group.getByText("Wetenschap").click();
    await page.waitForTimeout(600);
    await expectEvenRoom(group, `nl ${width} at the end`);
    // The fill is under the chosen word, as wide as its segment.
    const [fill, chosen] = await group.evaluate((el) => [el.querySelector("span[aria-hidden='true']")!, el.querySelector("[data-selected]")!].map((e) => {
      const r = e.getBoundingClientRect();
      return { left: r.left, width: r.width };
    }));
    expect(fill.left, `nl ${width}`).toBeCloseTo(chosen.left, 0);
    expect(fill.width, `nl ${width}`).toBeCloseTo(chosen.width, 0);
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
