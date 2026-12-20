// The Learn page's rules, apart from how the page is drawn: what's loaded, whether a round is running, the timer, the
// counters, the tag filter and how many rows the board may have. (The app has the same in LearnScreenState.swift.)
import { tr } from "@/i18n/I18n";
import { type Pair, rowCountOptions, type Tag } from "@/constants";

/** The round-length slider's last stop: no time limit. */
export const INFINITE_ROUND = 210;
export const MINIMUM_PAIRS = 5;

export interface LearnState {
  isLoading: boolean;
  pairs: Pair[];
  tags: Tag[];
  /** Tags unticked in the filter. Every tag starts ticked, and one made later is ticked too. */
  untickedTags: string[];
  /** "Only pairs with all selected tags": chosen in the tag list and remembered. See `combinesTags` for when it counts. */
  matchAllTags: boolean;
  rowCount: number;
  roundLength: number;
  isGameRunning: boolean;
  timeRemaining: number;
  refreshTrigger: number;
  solvedPairs: number;
  mistakePairs: number;
  /** What the round before came to, until it's cleared or a new round starts. */
  lastRound: { matches: number; mistakes: number } | null;
}

export type LearnAction =
  | { type: "loaded"; pairs: Pair[]; tags: Tag[] }
  | { type: "rowCount"; rows: number }
  | { type: "toggleTag"; id: string }
  | { type: "allTags"; ticked: boolean }
  | { type: "matchAllTags"; on: boolean }
  | { type: "roundLength"; seconds: number }
  | { type: "start" }
  | { type: "stop" }
  | { type: "tick" }
  | { type: "refresh" }
  | { type: "solved" }
  | { type: "mistake" }
  | { type: "clearLastRound" };

export const initialLearnState = (storedRowCount: number, matchAllTags = false): LearnState => ({
  isLoading: true,
  pairs: [],
  tags: [],
  untickedTags: [],
  matchAllTags,
  rowCount: rowCountOptions.includes(storedRowCount) ? storedRowCount : 5,
  roundLength: INFINITE_ROUND,
  isGameRunning: false,
  timeRemaining: INFINITE_ROUND,
  refreshTrigger: 0,
  solvedPairs: 0,
  mistakePairs: 0,
  lastRound: null,
});

function stop(state: LearnState): LearnState {
  const { solvedPairs: matches, mistakePairs: mistakes } = state;
  // A round in which nothing was picked leaves nothing to show.
  return { ...state, isGameRunning: false, lastRound: matches + mistakes > 0 ? { matches, mistakes } : state.lastRound };
}

export function learnReducer(state: LearnState, action: LearnAction): LearnState {
  // While a round runs, only the round itself changes anything.
  const isSetting = ["rowCount", "toggleTag", "allTags", "matchAllTags", "roundLength", "refresh"].includes(action.type);
  if (state.isGameRunning && isSetting) return state;

  switch (action.type) {
    case "loaded":
      return {
        ...state,
        isLoading: false,
        pairs: action.pairs,
        tags: action.tags,
        // The words can be read again on this page. An unticked tag that's gone would go on filtering, unseen.
        untickedTags: state.untickedTags.filter((id) => action.tags.some((tag) => tag.id === id)),
      };
    case "rowCount":
      return { ...state, rowCount: action.rows };
    case "toggleTag":
      return {
        ...state,
        untickedTags: state.untickedTags.includes(action.id)
          ? state.untickedTags.filter((id) => id !== action.id)
          : [...state.untickedTags, action.id],
      };
    case "allTags":
      return { ...state, untickedTags: action.ticked ? [] : state.tags.map((tag) => tag.id) };
    case "matchAllTags":
      return { ...state, matchAllTags: action.on };
    case "roundLength":
      return { ...state, roundLength: action.seconds, timeRemaining: action.seconds };
    case "start":
      return {
        ...state,
        isGameRunning: true,
        timeRemaining: state.roundLength,
        solvedPairs: 0,
        mistakePairs: 0,
        lastRound: null,
      };
    case "stop":
      return state.isGameRunning ? stop(state) : state;
    case "tick": {
      if (!state.isGameRunning || state.roundLength === INFINITE_ROUND) return state;
      const timeRemaining = Math.max(0, state.timeRemaining - 1);
      return timeRemaining === 0 ? stop({ ...state, timeRemaining }) : { ...state, timeRemaining };
    }
    case "refresh":
      return { ...state, refreshTrigger: state.refreshTrigger + 1 };
    case "solved":
      return { ...state, solvedPairs: state.solvedPairs + 1 };
    case "mistake":
      return { ...state, mistakePairs: state.mistakePairs + 1 };
    case "clearLastRound":
      return { ...state, lastRound: null };
  }
}

const tickedIds = (tags: Tag[], untickedTags: string[]) => tags.map((tag) => tag.id).filter((id) => !untickedTags.includes(id));

/** Whether "Only pairs with all selected tags" changes anything: not while every tag is ticked (that's the whole library,
 * and hardly any pair has every tag), and not with fewer than two. */
const combinesTags = (tags: Tag[], untickedTags: string[], matchAllTags: boolean) =>
  matchAllTags && untickedTags.length > 0 && tickedIds(tags, untickedTags).length > 1;

/** The pairs the board may use. With every tag ticked that's all of them, pairs without tags included; otherwise those with
 * any of the ticked tags, or with `matchAllTags` those that have all of them (and maybe more). */
export function playablePairs(pairs: Pair[], tags: Tag[], untickedTags: string[], matchAllTags = false): Pair[] {
  if (untickedTags.length === 0) return pairs;
  const ticked = tickedIds(tags, untickedTags);
  if (combinesTags(tags, untickedTags, matchAllTags)) {
    return pairs.filter((pair) => ticked.every((id) => pair.tag_ids.includes(id)));
  }
  const any = new Set(ticked);
  return pairs.filter((pair) => pair.tag_ids.some((id) => any.has(id)));
}

/** What the "Tags" row says about the ticks in its list. */
export function tagSummary(tags: Tag[], untickedTags: string[], matchAllTags = false): string {
  const ticked = tags.filter((tag) => !untickedTags.includes(tag.id));
  if (untickedTags.length === 0) return tr("All");
  if (ticked.length === 0) return tr("None");
  if (ticked.length === 1) return ticked[0].name;
  const counts = { ticked: ticked.length, total: tags.length };
  return combinesTags(tags, untickedTags, matchAllTags) ? tr("{ticked} of {total} combined", counts) : tr("{ticked} of {total}", counts);
}

export interface Shortage {
  title: string;
  hint: string;
  /** Ticking more tags can fix it. */
  tagsHelp: boolean;
  /** More words can fix it. Not when no tag is ticked: then no word counts. */
  wordsHelp: boolean;
  /** Turning off "Only pairs with all selected tags" can fix it. */
  matchAllHelps: boolean;
  /** The whole library has too few pairs: the three ways to get some are offered (adding, starter packs, a list). */
  firstSteps: boolean;
}

/** What stands between the player and a round, or null when there are enough pairs. */
export function shortage(
  pairs: Pair[],
  playable: Pair[],
  tags: Tag[],
  untickedTags: string[],
  matchAllTags = false,
): Shortage | null {
  if (playable.length >= MINIMUM_PAIRS) return null;
  if (pairs.length < MINIMUM_PAIRS) {
    const missing = MINIMUM_PAIRS - pairs.length;
    return {
      // With nothing yet it's an invitation: starter packs can be played without adding five pairs first.
      title: pairs.length === 0 ? tr("What would you like to practice?") : tr("Add {count} more word pairs to play", { count: missing }),
      hint: tr("Add them one by one, or import a list."),
      tagsHelp: false,
      wordsHelp: true,
      matchAllHelps: false,
      firstSteps: true,
    };
  }
  const ticked = tags.length - untickedTags.length;
  if (ticked <= 0) {
    return {
      title: tr("No tags chosen"),
      hint: tr("Choose tags to play with their words."),
      tagsHelp: true,
      wordsHelp: false,
      matchAllHelps: false,
      firstSteps: false,
    };
  }
  const one = ticked === 1;
  const count = playable.length;
  if (combinesTags(tags, untickedTags, matchAllTags)) {
    return {
      title: count === 0 ? tr("No pairs with all these tags") : tr("Only {count} pairs with all these tags", { count }),
      // More tags would leave even fewer pairs.
      hint: tr("Turn off “Only pairs with all selected tags”, choose fewer tags or add words to reach {count}.", { count: MINIMUM_PAIRS }),
      tagsHelp: true,
      wordsHelp: true,
      matchAllHelps: true,
      firstSteps: false,
    };
  }
  return {
    title:
      count === 0
        ? one
          ? tr("No pairs with this tag")
          : tr("No pairs with these tags")
        : one
          ? tr("Only {count} pairs with this tag", { count })
          : tr("Only {count} pairs with these tags", { count }),
    hint: tr("Choose more tags or add words to reach {count}.", { count: MINIMUM_PAIRS }),
    tagsHelp: true,
    wordsHelp: true,
    matchAllHelps: false,
    firstSteps: false,
  };
}

/** The rows that can be chosen, and the rows the board has. Endless mode keeps one spare pair for refills. The player's
 * choice itself is kept, so it comes back when more pairs are available again. */
export function rows(chosen: number, playableCount: number, endless: boolean): { options: number[]; count: number } {
  if (playableCount < MINIMUM_PAIRS) return { options: rowCountOptions, count: chosen };
  const most = endless ? playableCount - 1 : playableCount;
  return {
    options: rowCountOptions.filter((option) => option <= most),
    count: Math.min(chosen, Math.max(rowCountOptions[0], most)),
  };
}
