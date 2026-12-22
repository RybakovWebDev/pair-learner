// @vitest-environment jsdom
//
// The Learn screen around the board: counters, the round timer, Start/Stop, the last result, Refresh, and the tag filter. Supabase, the user and the router are mocked; timers are faked once the data has loaded.
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Pair, Tag } from "@/constants";
import { pairsFrom } from "../fixtures/pairs";

const db = vi.hoisted(() => ({ pairs: [] as unknown[], tags: [] as unknown[], fail: false }));

vi.mock("@/utils/supabase/client", async () => {
  const { mockQuery } = await import("./supabaseMock");
  return {
    supabase: { from: (table: string) => ({ select: () => mockQuery(table === "word-pairs" ? db.pairs : db.tags, db.fail) }) },
  };
});
vi.mock("@/contexts/UserContext", () => ({
  useUserContext: () => ({ user: { id: "u" }, loading: false, setUser: () => {} }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import Game from "@/components/Game";

const PAIRS = pairsFrom([
  ["Cat", "Gato"],
  ["Dog", "Perro"],
  ["House", "Casa"],
  ["Water", "Agua"],
  ["Book", "Libro"],
  ["Sun", "Sol"],
  ["Moon", "Luna"],
  ["Tree", "Árbol"],
]);

// --- helpers ---

const boardWords = () =>
  [...document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].map((b) => b.textContent!.trim());
const cell = (word: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button[aria-pressed]")].find((b) => b.textContent!.trim() === word)!;
const partner = (pairs: Pair[], word: string) => {
  const p = pairs.find((x) => x.word1 === word || x.word2 === word)!;
  return p.word1 === word ? p.word2 : p.word1;
};
const leftWords = () => boardWords().slice(0, boardWords().length / 2);
/** Left words that can still be picked (matched words stay on the board in normal mode). */
const openLeftWords = () => leftWords().filter((w) => !cell(w).getAttribute("aria-label")!.includes("matched"));
const result = () => screen.queryByText("Last round results")?.parentElement!.textContent!.replace("Last round results", "");
const statValue = (label: string) => screen.getByText(label).parentElement!.textContent!.replace(label, "").trim();
const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;

/** Steps fake time forward, letting React re-render and schedule its next timers in between. */
async function advance(ms: number, step = 50) {
  for (let left = ms; left > 0; left -= step) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(Math.min(step, left));
    });
  }
}

async function matchOne(pairs: Pair[]) {
  const [w] = openLeftWords();
  fireEvent.click(cell(w));
  fireEvent.click(cell(partner(pairs, w)));
  await advance(600);
}

async function makeMistake(pairs: Pair[]) {
  const [w] = openLeftWords();
  const openRight = boardWords()
    .slice(leftWords().length)
    .filter((r) => !cell(r).getAttribute("aria-label")!.includes("matched"));
  const wrong = openRight.find((r) => r !== partner(pairs, w))!;
  fireEvent.click(cell(w));
  fireEvent.click(cell(wrong));
  await advance(800);
}

async function renderGame({ pairs = PAIRS as unknown[], tags = [] as Tag[], saved = {} as Record<string, unknown> } = {}) {
  db.pairs = pairs;
  db.tags = tags;
  for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, JSON.stringify(v));
  render(<Game />);
  await waitFor(() => expect(screen.getByText("Start")).toBeTruthy());
  // The placeholders shown while loading are cells too, but empty ones.
  await waitFor(() => expect(boardWords().some((word) => word !== "")).toBe(true));
  vi.useFakeTimers();
}

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

// --- tests ---

describe("counters", () => {
  it("counts matches and mistakes during a game", async () => {
    await renderGame({ saved: { "pl-show-mistakes": true } });
    fireEvent.click(button("Start"));
    await matchOne(PAIRS);
    await matchOne(PAIRS);
    await makeMistake(PAIRS);
    expect(statValue("Matches:")).toBe("2");
    expect(statValue("Mistakes:")).toBe("1");
  });

  it("counts picks made during other picks' flashes exactly once each", async () => {
    await renderGame({ saved: { "pl-show-mistakes": true } });
    fireEvent.click(button("Start"));
    await advance(500);
    // Three correct picks and a wrong one, each started 50ms after the last, all flashing at once.
    const used: string[] = [];
    for (let i = 0; i < 3; i++) {
      const w = openLeftWords().find((x) => !used.includes(x))!; // words still flashing look open, so skip used ones
      used.push(w);
      fireEvent.click(cell(w));
      fireEvent.click(cell(partner(PAIRS, w)));
      await advance(50);
    }
    const w = openLeftWords().find((x) => !used.includes(x))!;
    const taken = [...used, w].map((x) => partner(PAIRS, x));
    const wrong = boardWords()
      .slice(leftWords().length)
      .find((r) => !taken.includes(r))!;
    fireEvent.click(cell(w));
    fireEvent.click(cell(wrong));
    await advance(1000);
    expect(statValue("Matches:")).toBe("3");
    expect(statValue("Mistakes:")).toBe("1");
    expect(document.querySelectorAll('button[aria-label*="matched"]')).toHaveLength(6);
  });

  it("starts the next game from zero after Stop", async () => {
    await renderGame({ saved: { "pl-show-mistakes": true } });
    fireEvent.click(button("Start"));
    await matchOne(PAIRS);
    await makeMistake(PAIRS);
    fireEvent.click(button("Stop"));
    await advance(1000);
    fireEvent.click(button("Start"));
    expect(statValue("Matches:")).toBe("0");
    expect(statValue("Mistakes:")).toBe("0");
  });

  // Regression test (fixed 2026-11-09): a timed round that ran out kept its counts, and the next game started from them.
  it("starts the next game from zero after a timed round runs out", async () => {
    await renderGame({ saved: { "pl-show-mistakes": true } });
    fireEvent.change(document.querySelector("input#length")!, { target: { value: "30" } });
    fireEvent.click(button("Start"));
    await matchOne(PAIRS);
    await makeMistake(PAIRS);
    expect(statValue("Matches:")).toBe("1");
    await advance(31_000, 250);
    expect(screen.queryByText("Matches:")).toBeNull();
    expect(result()).toBe("1 match · 1 mistake");
    fireEvent.click(button("Start"));
    expect(statValue("Matches:")).toBe("0");
    expect(statValue("Mistakes:")).toBe("0");
  });
});

describe("timed rounds", () => {
  it("counts down and stops the game at zero, with a fresh board", async () => {
    await renderGame();
    fireEvent.change(document.querySelector("input#length")!, { target: { value: "30" } });
    fireEvent.click(button("Start"));
    await matchOne(PAIRS);
    expect(screen.getByText(/^00:\d\d$/)).toBeTruthy();
    await advance(29_000, 250);
    expect(screen.getByText("00:01")).toBeTruthy();
    await advance(2000, 250);
    expect(screen.getByText("Start")).toBeTruthy();
    expect(screen.queryByText(/^00:\d\d$/)).toBeNull();
    // The board was re-dealt: nothing is left matched.
    expect(document.querySelectorAll('button[aria-label*="matched"]')).toHaveLength(0);
  });

  it("has no countdown when the round length is Infinite", async () => {
    await renderGame();
    fireEvent.click(button("Start"));
    await advance(5000, 250);
    expect(screen.queryByText(/^\d\d:\d\d$/)).toBeNull();
    expect(screen.getByText("Stop")).toBeTruthy();
  });
});

describe("a round has the screen to itself", () => {
  it("shows only the counters, the board and Stop", async () => {
    await renderGame();
    const words = boardWords();
    fireEvent.click(button("Start"));
    expect(boardWords()).toEqual(words);
    expect(document.querySelector("[data-round]")).toBeTruthy(); // hides the header and the footer
    for (const name of ["Learn", "Refresh list", "Number of rows", "Round length"]) {
      expect(screen.queryByText(name), name).toBeNull();
    }
    fireEvent.click(button("Stop"));
    expect(document.querySelector("[data-round]")).toBeNull();
    expect(boardWords()).toEqual(words); // nothing was matched
    for (const name of ["Learn", "Refresh list", "Number of rows", "Round length"]) screen.getByText(name);
  });

  it("keeps the keyboard focus on Start / Stop", async () => {
    await renderGame();
    button("Start").focus();
    fireEvent.click(button("Start"));
    expect(document.activeElement).toBe(button("Stop"));
    fireEvent.click(button("Stop"));
    expect(document.activeElement).toBe(button("Start"));
  });
});

describe("the last round's result", () => {
  it("stays until it's cleared or the next round starts", async () => {
    await renderGame({ saved: { "pl-show-mistakes": true } });
    fireEvent.click(button("Start"));
    await matchOne(PAIRS);
    await matchOne(PAIRS);
    await makeMistake(PAIRS);
    fireEvent.click(button("Stop"));
    expect(result()).toBe("2 matches · 1 mistake");
    fireEvent.click(button("Clear last round results"));
    await advance(200); // it fades out
    expect(result()).toBeUndefined();

    fireEvent.click(button("Start"));
    await advance(1000);
    await matchOne(PAIRS);
    fireEvent.click(button("Stop"));
    expect(result()).toBe("1 match · 0 mistakes");
    fireEvent.click(button("Start"));
    fireEvent.click(button("Stop"));
    expect(result()).toBeUndefined(); // a round without a pick
  });

  it("leaves the mistakes out when they aren't counted", async () => {
    await renderGame();
    fireEvent.click(button("Start"));
    await matchOne(PAIRS);
    fireEvent.click(button("Stop"));
    expect(result()).toBe("1 match");
  });
});

describe("loading", () => {
  it("offers another try when it fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    db.fail = true;
    db.pairs = PAIRS;
    render(<Game />);
    await screen.findByText("Your word pairs could not be loaded.");
    db.fail = false;
    fireEvent.click(button("Try again"));
    await waitFor(() => expect(boardWords()).toHaveLength(10));
  });
});

describe("refreshing", () => {
  it("re-deals on Refresh when no game is running", async () => {
    await renderGame({ pairs: pairsFrom(Array.from({ length: 300 }, (_, i): [string, string] => [`w${i}`, `v${i}`])) });
    const words = boardWords().join();
    fireEvent.click(button("Refresh list"));
    await advance(1000);
    expect(boardWords().join()).not.toBe(words);
  });
});

describe("tag filter", () => {
  const TAGS: Tag[] = [
    { id: "t-food", name: "Food", user_id: "u" } as Tag,
    { id: "t-few", name: "Few", user_id: "u" } as Tag,
  ];
  const FOOD = pairsFrom(
    [
      ["Bread", "Pan"],
      ["Milk", "Leche"],
      ["Apple", "Manzana"],
      ["Egg", "Huevo"],
      ["Rice", "Arroz"],
      ["Fish", "Pescado"],
    ],
    "f",
  ).map((p) => ({ ...p, tag_ids: ["t-food"] }));
  const FEW = pairsFrom([["Red", "Rojo"]], "r").map((p) => ({ ...p, tag_ids: ["t-few"] }));

  const tick = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name }));
  const ticks = () =>
    (screen.getAllByRole("checkbox") as HTMLInputElement[]).filter((box) => box.checked).map((box) => box.parentElement!.textContent);
  const tagsRow = () => screen.getByRole("button", { name: /^Tags/ });

  /** Leaves only this tag ticked. */
  async function playOnly(name: string) {
    fireEvent.click(tagsRow());
    tick("All tags");
    tick(name);
    await advance(1000);
  }

  it("has every tag ticked at first, and one row to tick or untick them all", async () => {
    await renderGame({ pairs: [...PAIRS, ...FOOD, ...FEW], tags: TAGS });
    expect(tagsRow().textContent).toBe("TagsAll");
    fireEvent.click(tagsRow());
    expect(ticks()).toEqual(["All tags", "Food", "Few"]);
    tick("Few");
    expect(ticks()).toEqual(["Food"]);
    expect(tagsRow().textContent).toBe("TagsFood");
    tick("All tags");
    expect(ticks()).toEqual(["All tags", "Food", "Few"]);
  });

  it("closes on Escape and on a click elsewhere, not on a tick", async () => {
    await renderGame({ pairs: [...PAIRS, ...FOOD], tags: TAGS });
    fireEvent.click(tagsRow());
    tick("Few");
    expect(screen.queryByRole("group", { name: "Tags to play with" })).not.toBeNull();
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("group", { name: "Tags to play with" })).toBeNull();
    fireEvent.click(tagsRow());
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("group", { name: "Tags to play with" })).toBeNull();
  });

  it("isn't there without tags", async () => {
    await renderGame();
    expect(screen.queryByRole("button", { name: /^Tags/ })).toBeNull();
  });

  it("plays only the pairs with the chosen tag, and caps the rows at their number", async () => {
    await renderGame({ pairs: [...PAIRS, ...FOOD, ...FEW], tags: TAGS, saved: { "pl-row-count": 8 } });
    expect(leftWords()).toHaveLength(8);
    await playOnly("Food");
    const foodWords = FOOD.flatMap((p) => [p.word1, p.word2]);
    expect(leftWords()).toHaveLength(6);
    for (const w of boardWords()) expect(foodWords).toContain(w);
  });

  it("says so when the chosen tags leave too few pairs, and opens the tags again", async () => {
    await renderGame({ pairs: [...PAIRS, ...FEW], tags: TAGS });
    await playOnly("Few");
    screen.getByText("Only 1 pair with this tag");
    expect(screen.queryByText("Start")).toBeNull();
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.click(button("Choose tags"));
    tick("All tags");
    await advance(1000);
    expect(button("Start")).toBeTruthy();
  });

  describe("with only pairs with all selected tags", () => {
    const KEY = "pl-match-all-tags";
    const THREE = [...TAGS, { id: "t-red", name: "Reddish", user_id: "u" } as Tag];
    const matchAll = () => screen.getByRole("checkbox", { name: "Only pairs with all selected tags" }) as HTMLInputElement;
    const BOTH = ["One", "Two", "Three", "Four", "Five"].map(
      (word, i) => ({ id: `b${i}`, user_id: "u", word1: word, word2: `${word}-b`, tag_ids: ["t-food", "t-few"] }) as Pair,
    );

    it("is off at first, has no effect while every tag is ticked, and is remembered", async () => {
      await renderGame({ pairs: [...PAIRS, ...FOOD, ...BOTH], tags: THREE });
      fireEvent.click(tagsRow());
      expect(matchAll().checked).toBe(false);
      expect(matchAll().disabled).toBe(true);
      tick("Reddish");
      expect(matchAll().disabled).toBe(false);
      expect(tagsRow().textContent).toBe("Tags2 of 3");
      fireEvent.click(matchAll());
      expect(matchAll().checked).toBe(true);
      expect(localStorage.getItem(KEY)).toBe("true");
      expect(tagsRow().textContent).toBe("Tags2 of 3, all required");
      // With every tag ticked it shows off, and the choice comes back with the next tag that's unticked.
      tick("Reddish");
      expect(matchAll().checked).toBe(false);
      expect(tagsRow().textContent).toBe("TagsAll");
      expect(localStorage.getItem(KEY)).toBe("true");
      tick("Reddish");
      expect(matchAll().checked).toBe(true);
    });

    it("plays only the pairs with both tags, and all of them again once it's off", async () => {
      await renderGame({ pairs: [...PAIRS, ...FOOD, ...FEW, ...BOTH], tags: THREE, saved: { [KEY]: true, "pl-row-count": 8 } });
      fireEvent.click(tagsRow());
      tick("Reddish");
      await advance(1000);
      expect([...leftWords()].sort()).toEqual(BOTH.map((p) => p.word1).sort());
      fireEvent.click(matchAll());
      await advance(1000);
      expect(leftWords()).toHaveLength(8);
    });

    it("can be turned off from the help when it leaves too few pairs", async () => {
      await renderGame({ pairs: [...PAIRS, ...FOOD, ...FEW], tags: THREE, saved: { [KEY]: true } });
      fireEvent.click(tagsRow());
      tick("Reddish");
      await advance(1000);
      screen.getByText("No pairs with all these tags");
      expect(screen.queryByText("Start")).toBeNull();
      fireEvent.click(button("Turn off: Only pairs with all selected tags"));
      await advance(1000);
      expect(button("Start")).toBeTruthy();
      expect(localStorage.getItem(KEY)).toBe("false");
      expect(tagsRow().textContent).toBe("Tags2 of 3");
    });
  });

  // Regression test (fixed 2026-11-09): tag_ids can be null in the database, which crashed the tag filter.
  it("treats pairs without a tag list as untagged", async () => {
    const untagged = PAIRS.map((p) => ({ ...p, tag_ids: null }));
    await renderGame({ pairs: [...untagged, ...FOOD], tags: TAGS });
    await playOnly("Food");
    const foodWords = FOOD.flatMap((p) => [p.word1, p.word2]);
    for (const w of boardWords()) expect(foodWords).toContain(w);
  });
});
