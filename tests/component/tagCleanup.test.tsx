// @vitest-environment jsdom
//
// Deleting tags must also take their ids off every pair, however many pairs there are.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { domAnimation, LazyMotion } from "framer-motion";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { db } = await vi.hoisted(async () => {
  const { createFakeDatabase } = await import("./fakeDatabase");
  return { db: createFakeDatabase() };
});
vi.mock("@/utils/supabase/client", () => ({ supabase: db.client }));

import DeleteAllData from "@/components/AccountSettings/DeleteAllData";
import { removeTagFromAllPairs } from "@/data/pairs";

const pairs = (count: number, tag_ids: string[], user_id = "u") =>
  Array.from({ length: count }, (_, i) => ({ id: `${user_id}-${i}`, user_id, word1: `w${i}`, word2: `v${i}`, tag_ids }));
const tag = (id: string, user_id = "u") => ({ id, user_id, name: id });
const tagIds = (user_id = "u") => db.rows("word-pairs").filter((row) => row.user_id === user_id).map((row) => row.tag_ids);

beforeEach(() => db.reset());
afterEach(() => cleanup());

it("deleting a tag cleans every pair, also past the API's 2,000-row limit, and keeps other tags", async () => {
  db.reset(pairs(2500, ["gone", "kept"]));
  await removeTagFromAllPairs("u", "gone");
  expect(tagIds().filter((ids) => ids.includes("gone"))).toHaveLength(0);
  expect(tagIds().every((ids) => ids.length === 1 && ids[0] === "kept")).toBe(true);
});

async function deleteAllTags() {
  render(
    <LazyMotion features={domAnimation}>
      <DeleteAllData user={{ id: "u" } as User} />
    </LazyMotion>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Delete all tags" }));
  fireEvent.click(await screen.findByRole("button", { name: "Delete all" }));
}

it("'Delete all tags' deletes the user's tags, empties their pairs' tag ids and keeps the pairs", async () => {
  db.reset([...pairs(3, ["a", "b"]), ...pairs(2, ["c"], "someone-else")], [tag("a"), tag("b"), tag("c", "someone-else")]);
  await deleteAllTags();
  await screen.findByText("All tags have been deleted.");
  expect(db.rows("tags").map((row) => row.id)).toEqual(["c"]);
  expect(tagIds()).toEqual([[], [], []]);
  expect(tagIds("someone-else")).toEqual([["c"], ["c"]]);
  expect((screen.getByRole("button", { name: "Delete all tags" }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole("button", { name: "Delete all word pairs" }) as HTMLButtonElement).disabled).toBe(false);
});

it("'Delete all tags' keeps the tags and shows the error when the pairs can't be updated", async () => {
  db.reset(pairs(1, ["a"]), [tag("a")]);
  db.failNext("word-pairs", "update");
  await deleteAllTags();
  await screen.findByText("update failed");
  expect(screen.queryByText("All tags have been deleted.")).toBeNull();
  expect(db.rows("tags")).toHaveLength(1);
});

it("the delete buttons are off when there's nothing to delete", async () => {
  render(
    <LazyMotion features={domAnimation}>
      <DeleteAllData user={{ id: "u" } as User} />
    </LazyMotion>,
  );
  for (const name of ["Delete all tags", "Delete all word pairs"]) {
    await waitFor(() => expect((screen.getByRole("button", { name }) as HTMLButtonElement).disabled).toBe(true));
  }
});
