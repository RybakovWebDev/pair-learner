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
      { type: "matchAllTags", on: true },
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

// The same cases as in the apps: LearnScreenStateTests.swift and LearnScreenStateTest.kt.
describe("only pairs with all selected tags", () => {
  const [de, es, animals, food] = ["de", "es", "animals", "food"].map(tag);
  const LIBRARY = [de, es, animals, food];
  const named = (id: string, ...tag_ids: string[]): Pair => ({ id, user_id: "u", word1: id, word2: id, tag_ids });
  const all = [
    named("de-cat", "de", "animals"),
    named("de-dog", "de", "animals", "food"), // one tag more than is asked for
    named("de-bread", "de", "food"),
    named("es-cat", "es", "animals"),
    named("es-bread", "es", "food"),
    named("untagged"),
  ];
  const ids = (unticked: string[], on = true) => playablePairs(all, LIBRARY, unticked, on).map((pair) => pair.id);

  it("plays the pairs that have every ticked tag, also those with more", () => {
    expect(ids(["es", "food"])).toEqual(["de-cat", "de-dog"]);
    expect(ids(["es"])).toEqual(["de-dog"]);
    expect(ids(["de", "food"])).toEqual(["es-cat"]);
    expect(ids(["animals", "food"])).toEqual([]);
  });

  it("is today's filter while it's off, whichever tags are ticked", () => {
    for (let mask = 0; mask < 16; mask++) {
      const unticked = LIBRARY.map((t) => t.id).filter((_, i) => mask & (1 << i));
      const any = mask === 0 ? all : all.filter((pair) => pair.tag_ids.some((id) => !unticked.includes(id)));
      expect(ids(unticked, false), unticked.join()).toEqual(any.map((pair) => pair.id));
      expect(playablePairs(all, LIBRARY, unticked), unticked.join()).toEqual(any);
    }
  });

  it("changes nothing with one tag ticked, with every tag, or with none", () => {
    for (const unticked of [["es", "animals", "food"], [], ["de", "es", "animals", "food"]])
      expect(ids(unticked), unticked.join()).toEqual(ids(unticked, false));
    expect(ids([])).toContain("untagged");
    expect(ids(["de", "es", "animals", "food"])).toEqual([]);
  });

  it("leaves pairs without tags out as soon as a tag is unticked, as without it", () => {
    for (const unticked of [["es"], ["es", "food"], ["es", "animals", "food"]]) {
      expect(ids(unticked)).not.toContain("untagged");
      expect(ids(unticked, false)).not.toContain("untagged");
    }
  });

  it("shows in the Tags row where it changes something", () => {
    expect(tagSummary(LIBRARY, ["es", "food"], true)).toBe("2 of 4, all required");
    expect(tagSummary(LIBRARY, ["es", "food"], false)).toBe("2 of 4");
    expect(tagSummary(LIBRARY, [], true)).toBe("All");
    expect(tagSummary(LIBRARY, ["es", "animals", "food"], true)).toBe("DE");
    expect(tagSummary(LIBRARY, ["de", "es", "animals", "food"], true)).toBe("None");
  });

  it("is named as a way out when it leaves too few pairs", () => {
    const say = (unticked: string[], on = true) => shortage(all, playablePairs(all, LIBRARY, unticked, on), LIBRARY, unticked, on);
    expect(say(["es", "food"])).toEqual({
      title: "Only 2 pairs with all these tags",
      hint: "Turn off “Only pairs with all selected tags”, choose fewer tags or add words to reach 5.",
      tagsHelp: true,
      wordsHelp: true,
      matchAllHelps: true,
      firstSteps: false,
    });
    expect(say(["es"])).toMatchObject({ title: "Only 1 pair with all these tags", matchAllHelps: true });
    expect(say(["animals", "food"])).toMatchObject({ title: "No pairs with all these tags", matchAllHelps: true });
    // Off again, there can be enough, or today's help says what's still missing.
    expect(say(["es"], false)).toBeNull();
    expect(say(["es", "food"], false)).toMatchObject({ title: "Only 4 pairs with these tags", matchAllHelps: false });
    // Where it changes nothing, turning it off wouldn't help: the help is today's.
    for (const unticked of [["es", "animals", "food"], ["de", "es", "animals", "food"]]) {
      expect(say(unticked)).toEqual(say(unticked, false));
      expect(say(unticked)).toMatchObject({ matchAllHelps: false });
    }
    expect(say([])).toBeNull();
  });

  it("is remembered, and takes effect between rounds only, as the ticks do", () => {
    expect(initialLearnState(5).matchAllTags).toBe(false);
    expect(initialLearnState(5, true).matchAllTags).toBe(true);
    const on = run(start, { type: "matchAllTags", on: true });
    expect(on.matchAllTags).toBe(true);
    const playing = run(on, { type: "start" });
    expect(run(playing, { type: "matchAllTags", on: false })).toBe(playing);
    expect(run(playing, { type: "stop" }, { type: "matchAllTags", on: false }).matchAllTags).toBe(false);
  });

  it("forgets a tag that was deleted elsewhere, ticked or not", () => {
    const loaded = { ...initialLearnState(5, true), tags: LIBRARY, pairs: all, untickedTags: ["es", "food"] };
    const left = (tags: Tag[]) => {
      const s = run(loaded, { type: "loaded", pairs: all, tags });
      return { unticked: s.untickedTags, ids: playablePairs(s.pairs, s.tags, s.untickedTags, s.matchAllTags).map((pair) => pair.id) };
    };
    // A ticked one: the others decide.
    expect(left([de, es, food])).toEqual({ unticked: ["es", "food"], ids: ["de-cat", "de-dog", "de-bread"] });
    // An unticked one, then both: every tag that's left is ticked, so everything plays.
    expect(left([de, animals, food])).toEqual({ unticked: ["food"], ids: ["de-cat", "de-dog"] });
    expect(left([de, animals])).toEqual({ unticked: [], ids: all.map((pair) => pair.id) });
    expect(left([])).toEqual({ unticked: [], ids: all.map((pair) => pair.id) });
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
