// @vitest-environment jsdom
//
// Learn screen limits: the minimum number of pairs, and which row counts are offered. In endless mode the board needs
// at least one spare pair (rows + 1) so there's always something to refill with.
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makePairs } from "./board";

const db = vi.hoisted(() => ({ pairs: [] as unknown[] }));

vi.mock("@/utils/supabase/client", async () => {
  const { mockQuery } = await import("./supabaseMock");
  return {
    supabase: { from: (table: string) => ({ select: () => mockQuery(table === "word-pairs" ? db.pairs : []) }) },
  };
});
vi.mock("@/contexts/UserContext", () => ({
  useUserContext: () => ({ user: { id: "u" }, loading: false, setUser: () => {} }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));

import Game from "@/components/Game";

const ALL = makePairs([
  ["Cat", "Gato"],
  ["Dog", "Perro"],
  ["House", "Casa"],
  ["Water", "Agua"],
  ["Book", "Libro"],
  ["Sun", "Sol"],
  ["Moon", "Luna"],
  ["Tree", "Árbol"],
]);

const rowOptions = () =>
  within(screen.getByRole("radiogroup", { name: "Number of rows" }))
    .getAllByRole("radio")
    .map((radio) => Number(radio.parentElement!.textContent));
const boardRows = () => document.querySelectorAll("button[aria-pressed]").length / 2;

async function renderGame(pairCount: number, saved: Record<string, unknown> = {}) {
  db.pairs = ALL.slice(0, pairCount);
  for (const [k, v] of Object.entries(saved)) localStorage.setItem(k, JSON.stringify(v));
  render(<Game />);
  await waitFor(() => expect(screen.getByText("Number of rows")).toBeTruthy());
}

beforeEach(() => localStorage.clear());
afterEach(() => cleanup());

describe("Learn screen limits", () => {
  it("asks for at least 5 pairs and has no Start below that", async () => {
    await renderGame(4);
    screen.getByText("Add 1 more word pair to play");
    expect(screen.queryByText("Start")).toBeNull();
  });

  // The app's first steps (19 December): three ways to get words while the whole library has fewer than five pairs.
  it("offers three ways to get words below 5 pairs", async () => {
    await renderGame(0);
    screen.getByText("What would you like to practice?");
    expect(screen.getByRole("link", { name: /Add your own words/ }).getAttribute("href")).toBe("/edit");
    fireEvent.click(screen.getByRole("button", { name: /Explore starter packs/ }));
    expect(await screen.findByRole("dialog", { name: "Starter packs" })).toBeTruthy();
    // (The sheet's own Close is the first; a message in it has one too.)
    fireEvent.click(within(screen.getByRole("dialog")).getAllByRole("button", { name: "Close" })[0]);
    fireEvent.click(screen.getByRole("button", { name: /Import a list/ }));
    expect(await screen.findByRole("dialog", { name: "Import a list" })).toBeTruthy();
  });

  it("offers row counts up to the number of pairs in normal mode", async () => {
    await renderGame(6);
    await waitFor(() => expect(boardRows()).toBe(5));
    expect(rowOptions()).toEqual([3, 4, 5, 6]);
  });

  it("offers row counts up to pairs - 1 in endless mode, leaving a spare pair for refills", async () => {
    await renderGame(6, { "pl-endless-mode": true });
    await waitFor(() => expect(boardRows()).toBe(5));
    expect(rowOptions()).toEqual([3, 4, 5]);
  });

  // Regression tests: a saved row count above what's allowed (after deleting pairs, or filtering by a tag) used to
  // leave the board stuck on "Not enough pairs available" (fixed 2026-10-06).
  it("lowers a saved row count that's too high (normal mode)", async () => {
    await renderGame(6, { "pl-row-count": 8 });
    await waitFor(() => expect(boardRows()).toBe(6), { timeout: 2000 });
  });

  it("lowers a saved row count that's too high (endless mode)", async () => {
    await renderGame(6, { "pl-endless-mode": true, "pl-row-count": 8 });
    await waitFor(() => expect(boardRows()).toBe(5), { timeout: 2000 });
  });

  it("offers all row counts when there are plenty of pairs", async () => {
    await renderGame(8, { "pl-row-count": 8 });
    await waitFor(() => expect(boardRows()).toBe(8));
    expect(rowOptions()).toEqual([3, 4, 5, 6, 7, 8]);
  });
});
