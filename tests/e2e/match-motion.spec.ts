import { expect, test, type Page } from "@playwright/test";

// What a word does when its pair is answered, as in the app (iOS 1.1.0): see MatchMotion.tsx. Played on the home page's demo,
// which needs no account, and filmed frame by frame.
test.use({ storageState: { cookies: [], origins: [] } });

const DEMO: [string, string][] = [
  ["🔥", "💧"], ["😀", "😢"], ["🌞", "🌧️"], ["👍", "👎"], ["😈", "😇"], ["🔑", "🔒"], ["🍅", "🍏"], ["😼", "🐶"], ["🍔", "🍟"], ["💡", "🔌"],
];
const partner = (w: string) => DEMO.find((p) => p.includes(w))!.find((x) => x !== w)!;

type Frame = { a: string; b: string; stars: number; light: number };

async function open(page: Page, settings: Record<string, boolean> = {}) {
  await page.addInitScript((s) => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))), settings);
  await page.goto("/");
  const cells = page.getByRole("region", { name: "Try it here" }).locator("button[aria-pressed]");
  await expect.poll(async () => (await cells.allInnerTexts()).every((t) => DEMO.flat().includes(t.trim()))).toBe(true);
  await page.waitForTimeout(400);
}

/** Answers the first word with its partner (or with another word), and films both words' tiles for 600 ms. */
function answer(page: Page, right: boolean) {
  return page.getByRole("region", { name: "Try it here" }).evaluate(async (demo, { right, pairs }) => {
    const cells = [...demo.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")];
    const text = (b: HTMLElement) => b.textContent!.trim();
    const first = cells.find((c) => !c.getAttribute("aria-label")!.includes("matched"))!;
    const mate = pairs.find((p: string[]) => p.includes(text(first)))!.find((x: string) => x !== text(first));
    const half = cells.length / 2;
    const side = cells.indexOf(first) < half ? cells.slice(half) : cells.slice(0, half);
    const second = right ? side.find((c) => text(c) === mate)! : side.find((c) => text(c) !== mate && !c.getAttribute("aria-label")!.includes("matched"))!;
    const tiles = [first.parentElement!, second.parentElement!];
    first.click();
    second.click();
    const frames: Frame[] = [];
    for (const start = performance.now(); performance.now() - start < 600; ) {
      await new Promise(requestAnimationFrame);
      const shown = (sel: string) => tiles.flatMap((t) => [...t.querySelectorAll<HTMLElement>(sel)]).filter((e) => getComputedStyle(e).display !== "none").length;
      frames.push({ a: tiles[0].style.transform, b: tiles[1].style.transform, stars: shown(":scope > span[class*=star]"), light: shown(":scope > span[class*=light]") });
    }
    return frames;
  }, { right, pairs: DEMO });
}

const lifted = (t: string) => -Number(/^translateY\((-?[\d.]+)px\)/.exec(t)?.[1] ?? 0);
const leanOf = (t: string) => Number(/rotate\((-?[\d.]+)deg\)/.exec(t)?.[1] ?? 0);

test("a right pair hops twice, both words alike, with a star at each side, and is still afterwards", async ({ page }) => {
  await open(page);
  const frames = await answer(page, true);
  const moving = frames.filter((f) => f.a !== "");
  expect(moving.length).toBeGreaterThan(10); // about 360 ms
  // In step: as high and leaning alike (the lean goes by each button's width, which can differ by a fraction of a pixel).
  expect(moving.every((f) => lifted(f.a) === lifted(f.b) && Math.abs(leanOf(f.a) - leanOf(f.b)) < 0.01)).toBe(true);
  const heights = moving.map((f) => lifted(f.a));
  expect(Math.max(...heights)).toBeGreaterThan(5);
  expect(Math.max(...heights)).toBeLessThanOrEqual(8);
  expect(moving.some((f) => f.stars === 4)).toBe(true); // two on each word
  expect(frames.at(-1)).toEqual({ a: "", b: "", stars: 0, light: 0 });
});

test("right pairs lean one way or the other, by chance", async ({ page }) => {
  await open(page);
  const leans = new Set<number>();
  // Each lean is a coin toss: twelve tries all the same way would happen once in about 2,000 runs.
  for (let i = 0; i < 12 && leans.size < 2; i++) {
    const frames = await answer(page, true);
    const first = frames.map((f) => leanOf(f.a)).find((l) => Math.abs(l) > 0.3);
    if (first) leans.add(Math.sign(first));
    await page.waitForTimeout(300);
  }
  expect([...leans].sort()).toEqual([-1, 1]);
});

test("with fast animations a right pair pulses in place, with a light across it and stars in the corners", async ({ page }) => {
  await open(page, { "pl-fast-animations": true });
  const frames = await answer(page, true);
  const moving = frames.filter((f) => f.a !== "");
  expect(moving.length).toBeGreaterThan(5); // about 220 ms
  expect(moving.every((f) => /^scale\(1(\.0\d+)?\)$/.test(f.a))).toBe(true);
  expect(Math.max(...moving.map((f) => Number(/scale\(([\d.]+)\)/.exec(f.a)![1])))).toBeLessThanOrEqual(1.015);
  expect(moving.some((f) => f.light === 2 && f.stars === 4)).toBe(true);
  expect(frames.at(-1)).toEqual({ a: "", b: "", stars: 0, light: 0 });
});

test("a wrong pair shakes a little, without stars, and the words can be tried again after half a second", async ({ page }) => {
  await open(page);
  const frames = await answer(page, false);
  const shifts = frames.filter((f) => f.a !== "").map((f) => Number(/translateX\((-?[\d.]+)px\)/.exec(f.a)![1]));
  expect(shifts.length).toBeGreaterThan(5);
  expect(Math.max(...shifts.map(Math.abs))).toBeLessThanOrEqual(3);
  expect(shifts.some((x) => x > 0.5) && shifts.some((x) => x < -0.5)).toBe(true);
  expect(frames.every((f) => f.stars === 0)).toBe(true);
  expect(frames.at(-1)!.a).toBe("");
});

test("with reduced motion an answer only changes colour, at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page);
  for (const right of [true, false]) {
    const frames = await answer(page, right);
    expect(frames.every((f) => f.a === "" && f.stars === 0 && f.light === 0)).toBe(true);
    await page.waitForTimeout(600);
  }
});
