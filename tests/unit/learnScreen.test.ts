import { describe, expect, it } from "vitest";

import type { Pair, Tag } from "@/constants";
import {
  initialLearnState,
  learnReducer,
  type LearnAction,
  type LearnState,
  playablePairs,
  rows,
  shortage,
  tagSummary,
} from "@/game/learnScreen";

const run = (state: LearnState, ...actions: LearnAction[]) => actions.reduce(learnReducer, state);
const start = initialLearnState(5);
const tag = (id: string) => ({ id, name: id.toUpperCase(), user_id: "u" }) as Tag;
const TAGS = [tag("a"), tag("b"), tag("c")];
const pairs = (count: number, ...tag_ids: string[]): Pair[] =>
  Array.from({ length: count }, (_, i) => ({ id: `${tag_ids}${i}`, user_id: "u", word1: "x", word2: "y", tag_ids }));

describe("a round", () => {
  it("starts from zero with a full timer, and forgets the last result", () => {
    const before = { ...start, roundLength: 60, timeRemaining: 12, solvedPairs: 4, mistakePairs: 2, lastRound: { matches: 4, mistakes: 2 } };
    expect(run(before, { type: "start" })).toMatchObject({
      isGameRunning: true,
      timeRemaining: 60,
      solvedPairs: 0,
      mistakePairs: 0,
      lastRound: null,
    });
  });

  it("leaves its result behind when it's stopped, until that's cleared", () => {
    const ended = run(start, { type: "start" }, { type: "solved" }, { type: "solved" }, { type: "mistake" }, { type: "stop" });
    expect(ended).toMatchObject({ isGameRunning: false, lastRound: { matches: 2, mistakes: 1 } });
    expect(run(ended, { type: "clearLastRound" }).lastRound).toBeNull();
  });

  it("leaves none when nothing was picked", () => {
    expect(run(start, { type: "start" }, { type: "stop" }).lastRound).toBeNull();
  });

  it("ends by itself when the time is up, with its result", () => {
    let s = run(start, { type: "roundLength", seconds: 30 }, { type: "start" }, { type: "solved" });
    for (let i = 0; i < 29; i++) s = run(s, { type: "tick" });
    expect(s).toMatchObject({ isGameRunning: true, timeRemaining: 1 });
    s = run(s, { type: "tick" });
    expect(s).toMatchObject({ isGameRunning: false, timeRemaining: 0, lastRound: { matches: 1, mistakes: 0 } });
    expect(run(s, { type: "tick" })).toBe(s);
  });

  it("has no end without a time limit", () => {
    const s = run(start, { type: "start" });
    expect(run(s, { type: "tick" })).toBe(s);
  });

  it("can't have its settings changed while it runs", () => {
    const s = run({ ...start, tags: TAGS }, { type: "start" });
    const settings: LearnAction[] = [
      { type: "rowCount", rows: 7 },
      { type: "toggleTag", id: "a" },
      { type: "allTags", ticked: false },
      { type: "roundLength", seconds: 30 },
      { type: "refresh" },
    ];
    for (const action of settings) expect(run(s, action), action.type).toBe(s);
  });
});

describe("the tag filter", () => {
  const all = [...pairs(6), ...pairs(3, "a"), ...pairs(2, "a", "b")];

  it("plays everything while every tag is ticked, pairs without tags too", () => {
    expect(playablePairs(all, TAGS, [])).toBe(all);
    expect(tagSummary(TAGS, [])).toBe("All");
  });

  it("otherwise plays pairs with any ticked tag", () => {
    expect(playablePairs(all, TAGS, ["a"])).toHaveLength(2); // those with b
    expect(playablePairs(all, TAGS, ["b"])).toHaveLength(5); // those with a
    expect(playablePairs(all, TAGS, ["a", "b", "c"])).toHaveLength(0);
    expect(tagSummary(TAGS, ["a"])).toBe("2 of 3");
    expect(tagSummary(TAGS, ["a", "c"])).toBe("B");
    expect(tagSummary(TAGS, ["a", "b", "c"])).toBe("None");
  });

  it("ticks and unticks one or all", () => {
    let s = run({ ...start, tags: TAGS }, { type: "toggleTag", id: "b" });
    expect(s.untickedTags).toEqual(["b"]);
    s = run(s, { type: "toggleTag", id: "b" });
    expect(s.untickedTags).toEqual([]);
    s = run(s, { type: "allTags", ticked: false });
    expect(s.untickedTags).toEqual(["a", "b", "c"]);
    expect(run(s, { type: "allTags", ticked: true }).untickedTags).toEqual([]);
  });
});

describe("too few pairs", () => {
  const say = (all: Pair[], unticked: string[] = []) => shortage(all, playablePairs(all, TAGS, unticked), TAGS, unticked);

  it("says what's missing and what helps", () => {
    expect(say(pairs(5))).toBeNull();
    // Fewer than five in the whole library: the three ways to get words (the app's first steps), whatever the tags.
    expect(say([])).toMatchObject({ title: "What would you like to practice?", tagsHelp: false, wordsHelp: true, firstSteps: true });
    expect(say(pairs(4))).toMatchObject({ title: "Add 1 more word pair to play", tagsHelp: false, firstSteps: true });
    expect(say(pairs(4, "a"), ["a"])).toMatchObject({ title: "Add 1 more word pair to play", firstSteps: true });
    // Enough in all, too few with the ticked tags: the help with tags stays as it was.
    expect(say(pairs(9), ["a", "b", "c"])).toMatchObject({ title: "No tags chosen", tagsHelp: true, wordsHelp: false, firstSteps: false });
    expect(say(pairs(9), ["a"])).toMatchObject({ title: "No pairs with these tags", tagsHelp: true, wordsHelp: true, firstSteps: false });
    expect(say([...pairs(9), ...pairs(1, "a")], ["b", "c"])).toMatchObject({ title: "Only 1 pair with this tag" });
  });
});

describe("rows", () => {
  it("offers what the pairs allow, with one spare in endless mode, and remembers the choice", () => {
    expect(rows(5, 20, false)).toEqual({ options: [3, 4, 5, 6, 7, 8], count: 5 });
    expect(rows(8, 6, false)).toEqual({ options: [3, 4, 5, 6], count: 6 });
    expect(rows(8, 6, true)).toEqual({ options: [3, 4, 5], count: 5 });
    expect(rows(8, 2, true)).toEqual({ options: [3, 4, 5, 6, 7, 8], count: 8 });
  });

  it("starts with 5 when what was saved isn't an option", () => {
    expect(initialLearnState(7).rowCount).toBe(7);
    expect(initialLearnState(99).rowCount).toBe(5);
  });
});
