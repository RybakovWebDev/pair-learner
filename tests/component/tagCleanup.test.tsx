// @vitest-environment jsdom
//
// Deleting tags must also take their ids off every pair, however many pairs there are.
import { act, renderHook } from "@testing-library/react";
import type { User } from "@supabase/supabase-js";
import { beforeEach, expect, it, vi } from "vitest";

const { db } = await vi.hoisted(async () => {
  const { createFakeDatabase } = await import("./fakeDatabase");
  return { db: createFakeDatabase() };
});
vi.mock("@/utils/supabase/client", () => ({ supabase: db.client }));

import { useDeleteAllData } from "@/components/AccountSettings/DeleteAllData";
import { removeTagFromAllPairs } from "@/data/pairs";

const pairs = (count: number, tag_ids: string[], user_id = "u") =>
  Array.from({ length: count }, (_, i) => ({ id: `${user_id}-${i}`, user_id, word1: `w${i}`, word2: `v${i}`, tag_ids }));
const tag = (id: string, user_id = "u") => ({ id, user_id, name: id });
const tagIds = (user_id = "u") => db.rows("word-pairs").filter((row) => row.user_id === user_id).map((row) => row.tag_ids);

beforeEach(() => db.reset());

it("deleting a tag cleans every pair, also past the API's 2,000-row limit, and keeps other tags", async () => {
  db.reset(pairs(2500, ["gone", "kept"]));
  await removeTagFromAllPairs("u", "gone");
  expect(tagIds().filter((ids) => ids.includes("gone"))).toHaveLength(0);
  expect(tagIds().every((ids) => ids.length === 1 && ids[0] === "kept")).toBe(true);
});

async function deleteAllTags() {
  const { result } = renderHook(() => useDeleteAllData({ id: "u" } as User));
  act(() => result.current.handleDeleteAllClick("categories"));
  await act(() => result.current.handleConfirmDeleteAll());
  return result.current;
}

it("'Delete all tags' deletes the user's tags, empties their pairs' tag ids and keeps the pairs", async () => {
  db.reset([...pairs(3, ["a", "b"]), ...pairs(2, ["c"], "someone-else")], [tag("a"), tag("b"), tag("c", "someone-else")]);
  const { deleteAllSuccess } = await deleteAllTags();
  expect(deleteAllSuccess).toBe("All tags have been deleted.");
  expect(db.rows("tags").map((row) => row.id)).toEqual(["c"]);
  expect(tagIds()).toEqual([[], [], []]);
  expect(tagIds("someone-else")).toEqual([["c"], ["c"]]);
});

it("'Delete all tags' keeps the tags and shows the error when the pairs can't be updated", async () => {
  db.reset(pairs(1, ["a"]), [tag("a")]);
  db.failNext("word-pairs", "update");
  const { deleteAllError, deleteAllSuccess } = await deleteAllTags();
  expect(deleteAllError).toBe("update failed");
  expect(deleteAllSuccess).toBeNull();
  expect(db.rows("tags")).toHaveLength(1);
});
