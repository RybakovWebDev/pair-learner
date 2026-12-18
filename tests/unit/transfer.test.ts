import { describe, expect, it, vi } from "vitest";

vi.mock("@/utils/supabase/client", () => ({ supabase: {} }));

import type { Pair, Tag } from "@/constants";
import { planCombine } from "@/data/transfer";

// "Combine them" on signing in, as in the app: the browser's words go into the account, a pair with exactly the same two
// words as one there is skipped, and a tag with the same name becomes the account's tag.

const pair = (word1: string, word2: string, tag_ids: string[] = []) => ({ id: `${word1}-${word2}`, word1, word2, tag_ids, user_id: "local" }) as Pair;
const tag = (id: string, name: string) => ({ id, name, user_id: "x" }) as Tag;

describe("combining", () => {
  const local = {
    pairs: [pair("Hund", "dog", ["l-animals", "l-new"]), pair("Katze", "cat"), pair("Haus", "House")],
    tags: [tag("l-animals", "Animals"), tag("l-new", "New")],
  };
  const account = { pairs: [pair("Katze", "cat"), pair("Haus", "house")], tags: [tag("a-animals", "Animals")] };

  it("skips exact duplicates only, and gives tags the account's ids by name", () => {
    const plan = planCombine(local, account, "u");
    expect(plan.skipped).toBe(1); // Katze/cat; Haus/House differs in case, so it's kept
    expect(plan.newPairs.map((p) => p.word1)).toEqual(["Hund", "Haus"]);
    expect(plan.newPairs[0].tag_ids).toEqual(["a-animals", plan.newTags[0].id]);
    expect(plan.newPairs.every((p) => p.user_id === "u")).toBe(true);
    expect(plan.newTags.map((t) => t.name)).toEqual(["New"]);
  });

  it("finds nothing more to do once it's done, so trying again adds nothing twice", () => {
    const first = planCombine(local, account, "u");
    const after = { pairs: [...account.pairs, ...first.newPairs], tags: [...account.tags, ...first.newTags] };
    const again = planCombine(local, after, "u");
    expect(again.newPairs).toEqual([]);
    expect(again.newTags).toEqual([]);
  });

  it("gives everything new ids: a copy kept at sign-out has the ids of rows that are still in an account", () => {
    const plan = planCombine(local, { pairs: [], tags: [] }, "u");
    const localIds = new Set([...local.pairs.map((p) => p.id), ...local.tags.map((t) => t.id)]);
    expect(plan.newPairs.some((p) => localIds.has(p.id!))).toBe(false);
    expect(plan.newTags.some((t) => localIds.has(t.id))).toBe(false);
    // and the pairs carry the new tags' ids
    const newTagIds = new Set(plan.newTags.map((t) => t.id));
    expect(plan.newPairs[0].tag_ids!.every((id) => newTagIds.has(id))).toBe(true);
  });
});
