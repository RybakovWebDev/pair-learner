import { beforeEach, expect, it, vi } from "vitest";

// Every pair is loaded, in order, however many there are, and without one request waiting for the other.
const { server } = vi.hoisted(() => ({
  server: { rows: [] as { id: number }[], open: 0, mostOpen: 0, requests: [] as number[], failsAt: -1 },
}));
vi.mock("@/utils/supabase/client", () => {
  const query = {
    select: () => query,
    eq: () => query,
    or: () => query,
    order: () => query,
    range: async (from: number, to: number) => {
      server.requests.push(from);
      server.mostOpen = Math.max(server.mostOpen, ++server.open);
      await new Promise((resolve) => setTimeout(resolve, from === 1000 ? 15 : 5)); // the second one is slow
      server.open--;
      if (from === server.failsAt) return { data: null, error: { message: "failed" } };
      return { data: server.rows.slice(from, to + 1), error: null };
    },
  };
  return { supabase: { from: () => query } };
});

import { fetchAllPairs, searchPairs } from "@/data/pairs";

const fill = (count: number) => (server.rows = Array.from({ length: count }, (_, id) => ({ id })));

beforeEach(() => Object.assign(server, { open: 0, mostOpen: 0, requests: [], failsAt: -1 }));

it("loads a small library with one request", async () => {
  fill(999);
  expect((await fetchAllPairs("u")).data).toHaveLength(999);
  expect(server.requests).toEqual([0]);
});

it.each([1000, 4500, 6000, 12345])("loads all of %i pairs in order, several requests at a time", async (count) => {
  fill(count);
  const { data } = await fetchAllPairs("u");
  expect(data).toEqual(server.rows);
  expect(server.mostOpen).toBeGreaterThan(1);
  expect(server.mostOpen).toBeLessThanOrEqual(5);
});

it("says so when one of them fails", async () => {
  fill(4500);
  server.failsAt = 3000;
  expect(await fetchAllPairs("u")).toEqual({ data: null, error: { message: "failed" } });
});

it("stops loading a search nobody waits for any more", async () => {
  fill(12345);
  let isWanted = true;
  const found = searchPairs("u", "a", [], () => isWanted);
  isWanted = false;
  await found;
  expect(server.requests).toEqual([0]);
});
