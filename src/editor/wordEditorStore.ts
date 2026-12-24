// The Word Editor's data and rules, apart from how the page is drawn. There's no Edit button: what's typed is kept here as
// it's typed, and saved when the focus leaves the card. Every card knows three things: what it shows, what was last
// handed over for saving (`committed`), and what the database has (`saved`). One loop per card brings the database up to
// what was committed, so it doesn't matter in which order cards are left and entered, or how fast.
import type { PostgrestError } from "@supabase/supabase-js";

import type { Pair, Tag } from "@/constants";
import { isStoredAlready, mayHaveArrived, newId } from "@/data/ids";
import { isAccountFull } from "@/data/limits";
import type { Library } from "@/data/library";
import type { PageCursor } from "@/data/pairs";
import { tr } from "@/i18n/I18n";

type Words = Pick<Pair, "word1" | "word2">;

/** A pair in the editor. `key` is its identity on the page: the database id for a loaded pair, or `temp-…` for one added
 * here, kept after it's saved so that its card stays the same. `id` is the database id, or null until it's saved. */
export interface EditorPair extends Words {
  key: string;
  id: string | null;
  tag_ids: string[];
  committed: Words | null;
  saved: (Words & { tag_ids: string[] }) | null;
}

export interface EditorTag {
  key: string;
  id: string | null;
  name: string;
  committed: string | null;
  saved: string | null;
}

export interface PairErrors {
  word1?: string;
  word2?: string;
  general?: string;
  /** The general message is about a save that can be tried again. */
  canRetry?: boolean;
  /** It's being tried again: the message stays until that's decided. */
  isRetrying?: boolean;
}

export interface TagError {
  text: string;
  canRetry?: boolean;
  isRetrying?: boolean;
  /** The name itself is wrong (empty, or there already), rather than saving it. */
  isName?: boolean;
}

/** A deletion that can still be undone. */
export interface Undo {
  id: number;
  text: string;
  status: "ready" | "busy" | "failed";
}

export interface EditorState {
  status: "loading" | "ready" | "failed";
  /** Every pair the page knows, by key. The two lists below hold keys, so a change shows in both. */
  pairsByKey: Record<string, EditorPair>;
  /** The loaded part of the library, newest first. */
  browse: string[];
  /** What a search found, or null when there's no search. */
  results: string[] | null;
  totalCount: number;
  hasMore: boolean;
  isLoadingMore: boolean;
  errors: Record<string, PairErrors>;
  confirmingPair: string | null;
  isSelecting: boolean;
  selected: string[];
  query: string;
  isSearching: boolean;
  searchFailed: boolean;
  tags: EditorTag[];
  tagErrors: Record<string, TagError>;
  confirmingTag: string | null;
  /** How many pairs have each tag, by its id. Null until counted, or when that failed. */
  tagUse: Record<string, number> | null;
  /** Deletions that can be undone, the latest last. */
  undos: Undo[];
}

export const PAGE_SIZE = 30;
const SEARCH_DELAY = 300;
/** Deletions that can be undone at the same time. */
const MOST_UNDOS = 3;

const INITIAL: EditorState = {
  status: "loading",
  pairsByKey: {},
  browse: [],
  results: null,
  totalCount: 0,
  hasMore: false,
  isLoadingMore: false,
  errors: {},
  confirmingPair: null,
  isSelecting: false,
  selected: [],
  query: "",
  isSearching: false,
  searchFailed: false,
  tags: [],
  tagErrors: {},
  confirmingTag: null,
  tagUse: null,
  undos: [],
};

const loadedPair = (pair: Pair): EditorPair => {
  const tag_ids = pair.tag_ids ?? [];
  const words = { word1: pair.word1, word2: pair.word2 };
  return { key: pair.id, id: pair.id, ...words, tag_ids, committed: words, saved: { ...words, tag_ids } };
};
const loadedTag = (tag: Tag): EditorTag => ({
  key: tag.id,
  id: tag.id,
  name: tag.name,
  committed: tag.name,
  saved: tag.name,
});

const sameWords = (a: Words | null, b: Words | null) => a?.word1 === b?.word1 && a?.word2 === b?.word2;
const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);
/** The change from `from` to `to`, made to the tags as they are `now`: what another device ticked or unticked stays. */
const changedTags = (now: string[], from: string[], to: string[]) => [
  ...new Set([...now.filter((id) => to.includes(id) || !from.includes(id)), ...to.filter((id) => !from.includes(id))]),
];
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const without = <T>(record: Record<string, T>, ...keys: string[]) =>
  Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));

/** `list` with the `removed` keys back where they were in `before`: each after the one it used to follow, or else before
 * the one it used to precede. Keys that weren't in `before` are left out. */
export function putBack(list: string[], before: string[], removed: string[]): string[] {
  const result = [...list];
  before.forEach((key, i) => {
    if (!removed.includes(key) || result.includes(key)) return;
    const previous = before.slice(0, i).findLast((k) => result.includes(k));
    const next = before.slice(i + 1).find((k) => result.includes(k));
    const position = previous ? result.indexOf(previous) + 1 : next ? result.indexOf(next) : result.length;
    result.splice(position, 0, key);
  });
  return result;
}

export class WordEditorStore {
  private state = INITIAL;
  private listeners = new Set<() => void>();
  private nextKey = 1;
  /** Cards whose saving loop is running, with its end. */
  private saving = new Map<string, Promise<void>>();
  private deleting = new Set<string>();
  /** The card the cursor is in. */
  private focused: string | null = null;
  /** The last loaded pair: the next page starts after it. */
  private cursor: PageCursor | null = null;
  /** Goes up when the list starts again, so that a page asked for before isn't added to the new one. */
  private listVersion = 0;
  /** After a large import the list starts again from its first page, as soon as nothing is in the way. */
  private reloadPending = false;
  /** The tags are read again with the next reload: a starter pack made or deleted some. */
  private tagsPending = false;
  private isReloading = false;
  /** Goes up with everything that changes what the first page is, so that an answer from before isn't shown. */
  private changes = 0;
  /** The database ids of new pairs and tags, by key: the same for every try to add one. */
  private newIds = new Map<string, string>();
  /** Pairs taken away here that the database may have all the same, because the answer to adding them got lost. */
  private strays = new Set<string>();
  /** Tag clean-ups that are running, and the pairs whose tags were ticked meanwhile: those are written once more after. */
  private cleanups = 0;
  private retag = new Set<string>();
  /** Tags deleted here. The database can have them on a pair a little longer. */
  private goneTags = new Set<string>();
  /** The page came back to the front: what's shown is read again, as soon as nothing is in the way. */
  private refreshPending = false;
  private isRefreshing = false;
  private isLoading = false;
  /** How to undo what's in `undos`, by its id. `addPairs` is for a deleted tag: pairs brought back before it. */
  private undoing = new Map<number, { restore: () => Promise<PostgrestError | null>; tagId?: string; addPairs?: (ids: string[]) => void }>();
  private tagUseVersion = 0;
  /** Undo was asked for while the delete was still on its way: it follows as soon as that has arrived. */
  private undoNext = false;
  private searchTimer: ReturnType<typeof setTimeout> | undefined;
  private searchVersion = 0;

  constructor(private library: Library) {}

  private get userId() {
    return this.library.userId;
  }

  getState = () => this.state;

  /** Reads one pair, for a card that follows only its own (`useSyncExternalStore`). A card that's fading out after its pair
   * is gone keeps showing it as it was last. */
  pairReader = (key: string) => {
    let last = this.state.pairsByKey[key];
    return () => (last = this.state.pairsByKey[key] ?? last);
  };

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private set(changes: Partial<EditorState>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  // ---- Loading ----

  /** Loads the first page and the tags, once: a second answer would replace what has been added meanwhile. (In development
   * React starts every page twice.) After a failure it can be called again. */
  load = async () => {
    if (this.isLoading || this.state.status === "ready") return;
    this.isLoading = true;
    this.set({ status: "loading" });
    const [count, page, tags] = await Promise.all([
      this.library.countPairs(),
      this.library.fetchPairsPage(0, PAGE_SIZE - 1),
      this.library.fetchTagsNewestFirst(),
    ]);
    this.isLoading = false;
    const error = count.error ?? page.error ?? tags.error;
    if (error) {
      console.error("Error loading the Word Editor:", error);
      this.set({ status: "failed" });
      return;
    }
    this.showFirstPage(page.data!, count.count ?? 0);
    this.set({ status: "ready", tags: tags.data!.map(loadedTag) });
  };

  /** Whether a card has something that isn't in the database. */
  private isUnsaved(pair: EditorPair) {
    return !sameWords(pair, pair.committed) || !sameWords(pair.committed, pair.saved);
  }

  /** Shows the first page. Cards with unsaved words stay, above it if they aren't on it. */
  private showFirstPage(rows: Pair[], totalCount: number) {
    this.listVersion++;
    const open = this.state.browse.map((key) => this.state.pairsByKey[key]).filter((pair) => this.isUnsaved(pair));
    const { pairsByKey, keys } = this.add(rows, Object.fromEntries(open.map((pair) => [pair.key, pair])));
    const browse = [...open.map((pair) => pair.key).filter((key) => !keys.includes(key)), ...keys];
    this.setCursor(rows);
    this.set({
      pairsByKey,
      browse,
      totalCount: totalCount + open.filter((pair) => pair.id === null).length,
      hasMore: rows.length === PAGE_SIZE,
      isLoadingMore: false,
      errors: Object.fromEntries(Object.entries(this.state.errors).filter(([key]) => open.some((pair) => pair.key === key))),
      selected: this.state.selected.filter((key) => browse.includes(key)),
    });
  }

  /** The tab came back to the front, maybe after days: other devices may have changed the words since. */
  refresh = () => {
    if (this.state.status !== "ready") return;
    this.refreshPending = true;
    void this.refreshIfPending();
  };

  /** Reads what's shown again without starting over: as many pairs as were loaded, the open search too, and every card that's
   * still there stays itself. Cards with unsaved changes stay as they are. It waits like `reloadIfPending`; without a
   * connection the page stays as it is. */
  private async refreshIfPending() {
    const isBlocked = () =>
      this.focused !== null || this.saving.size > 0 || this.deleting.size > 0 || this.cleanups > 0 ||
      this.state.isSearching || this.state.isLoadingMore || this.reloadPending || this.state.undos.some((undo) => undo.status === "busy");
    if (this.isRefreshing) return;
    while (this.refreshPending && !isBlocked()) {
      this.isRefreshing = true;
      const { changes, listVersion, state: before } = this;
      const answer = await this.readAgain(before);
      this.isRefreshing = false;
      if (!answer) {
        this.refreshPending = false;
        return;
      }
      const { browse, results, query, tags } = this.state;
      const isOutdated =
        changes !== this.changes || listVersion !== this.listVersion || browse !== before.browse || results !== before.results || query !== before.query || tags !== before.tags;
      if (isOutdated || isBlocked()) continue;
      this.refreshPending = false;
      this.showAgain(answer);
    }
  }

  /** Everything `showAgain` needs, or null if something couldn't be read. */
  private async readAgain({ browse, query, totalCount }: EditorState) {
    const count = await this.library.countPairs();
    // Room for what's new, so that the last cards don't drop off the end. The database gives at most 2,000 rows at a time.
    const wanted = Math.min(2000, Math.max(PAGE_SIZE, browse.length + Math.max(0, (count.count ?? 0) - totalCount)));
    const [page, tags, found] = await Promise.all([
      this.library.fetchPairsPage(0, wanted - 1),
      this.library.fetchTagsNewestFirst(),
      query.trim() ? this.find(query) : null,
    ]);
    const error = count.error ?? page.error ?? tags.error ?? found?.error;
    if (error) {
      console.error("Error reading the words again:", error);
      return null;
    }
    return { total: count.count ?? 0, rows: page.data as Pair[], tags: tags.data as Tag[], found: found && (found.data as Pair[]) };
  }

  private showAgain({ total, rows, tags, found }: NonNullable<Awaited<ReturnType<WordEditorStore["readAgain"]>>>) {
    this.listVersion++;
    const { state } = this;
    const open = state.browse.filter((key) => this.isUnsaved(state.pairsByKey[key]));
    const page = this.add(rows, state.pairsByKey);
    const results = found && this.add(found, page.pairsByKey);
    const browse = [...open.filter((key) => !page.keys.includes(key)), ...page.keys];
    const shown = new Set([...browse, ...(results?.keys ?? [])]);
    const { pairsByKey } = results ?? page;
    this.setCursor(rows);

    const tagOfId = new Map(state.tags.map((tag) => [tag.id, tag]));
    const isTagOpen = (tag: EditorTag) => tag.name !== tag.committed || tag.committed !== tag.saved;
    this.set({
      pairsByKey: Object.fromEntries([...shown].map((key) => [key, pairsByKey[key]])),
      browse,
      results: results ? results.keys : null,
      totalCount: total + open.filter((key) => pairsByKey[key].id === null).length,
      hasMore: rows.length < total,
      errors: Object.fromEntries(Object.entries(state.errors).filter(([key]) => shown.has(key))),
      selected: state.selected.filter((key) => shown.has(key)),
      tags: [
        ...state.tags.filter((tag) => tag.id === null),
        ...tags.map((tag) => {
          const known = tagOfId.get(tag.id);
          return known && isTagOpen(known) ? known : { ...loadedTag(tag), key: known?.key ?? tag.id };
        }),
      ],
    });
    if (state.tagUse) void this.loadTagUse();
  }

  private setCursor(rows: Pair[]) {
    const last = rows.at(-1);
    if (last) this.cursor = { created_at: last.created_at!, id: last.id };
  }

  loadMore = async () => {
    const { isLoadingMore, query } = this.state;
    if (isLoadingMore || query || !this.cursor) return;
    const version = this.listVersion;
    const isOutdated = this.watchChanges();
    this.set({ isLoadingMore: true });
    const { data, error } = await this.library.fetchPairsAfter(this.cursor, PAGE_SIZE);
    if (version !== this.listVersion) return;
    if (error) {
      console.error("Error fetching more pairs:", error);
      this.set({ isLoadingMore: false });
      return;
    }
    const { pairsByKey, browse } = this.state;
    const keys = this.add(data, pairsByKey, isOutdated());
    this.setCursor(data);
    this.set({
      pairsByKey: keys.pairsByKey,
      browse: [...browse, ...keys.keys.filter((key) => !browse.includes(key) && !this.deleting.has(key))],
      hasMore: data.length === PAGE_SIZE,
      isLoadingMore: false,
    });
  };

  /** Call it before asking for pairs. The function it returns says whether something was being saved meanwhile: the answer
   * may then be older than what's on the page. */
  private watchChanges() {
    const { changes } = this;
    const wasSaving = this.saving.size > 0;
    return () => wasSaving || changes !== this.changes;
  }

  /** The id a new pair or tag is stored under. */
  private idFor(key: string) {
    const id = this.newIds.get(key) ?? newId();
    this.newIds.set(key, id);
    return id;
  }

  /** Adds rows to the known pairs. One that's known already keeps its key, and what's typed in it. With `keepKnown` it
   * stays as it is altogether. */
  private add(rows: Pair[], known: Record<string, EditorPair>, keepKnown = false) {
    const keyOfId = new Map(Object.values(known).map((pair) => [pair.id, pair.key]));
    const pairsByKey = { ...known };
    const keys = rows.map((row) => {
      const key = keyOfId.get(row.id) ?? row.id;
      const pair = pairsByKey[key];
      const isBusy = pair && (keepKnown || this.saving.has(key) || this.deleting.has(key) || this.isUnsaved(pair));
      if (!isBusy) pairsByKey[key] = { ...loadedPair(row), key };
      return key;
    });
    return { pairsByKey, keys };
  }

  // ---- Pairs ----

  private changePair(key: string, changes: Partial<EditorPair>) {
    const pair = this.state.pairsByKey[key];
    if (pair) this.set({ pairsByKey: { ...this.state.pairsByKey, [key]: { ...pair, ...changes } } });
  }

  private setError(key: string, error: PairErrors | null) {
    const errors = without(this.state.errors, key);
    this.set({ errors: error ? { ...errors, [key]: error } : errors });
  }

  /** Takes cards off the page. Returns how to bring (some of) them back where they were. The pairs themselves stay in
   * `pairsByKey` meanwhile: one that was still being added gets its id there. */
  private remove(keys: string[]) {
    const { browse, results, pairsByKey, totalCount } = this.state;
    const keep = (key: string) => !keys.includes(key);
    this.set({
      browse: browse.filter(keep),
      results: results?.filter(keep) ?? null,
      selected: this.state.selected.filter(keep),
      errors: without(this.state.errors, ...keys),
      totalCount: totalCount - keys.length,
    });
    return (back: string[]) => {
      const now = this.state;
      this.set({
        pairsByKey: {
          ...now.pairsByKey,
          ...Object.fromEntries(back.map((key) => [key, now.pairsByKey[key] ?? pairsByKey[key]])),
        },
        browse: putBack(now.browse, browse, back),
        results: now.results && results ? putBack(now.results, results, back) : now.results,
        totalCount: now.totalCount + back.length,
      });
    };
  }

  /** Takes away a card that was never saved. */
  private discard(key: string) {
    this.remove([key]);
    this.set({ pairsByKey: without(this.state.pairsByKey, key) });
  }

  /** The new card that isn't complete yet, if there is one. */
  private draft() {
    return this.state.browse.find((key) => {
      const pair = this.state.pairsByKey[key];
      return pair.id === null && pair.committed === null;
    });
  }

  get isAdding() {
    return this.draft() !== undefined;
  }

  /** Puts an empty card at the top and returns its key. */
  addPair = (): string => {
    const existing = this.draft();
    if (existing) return existing;
    this.changes++;
    const key = `temp-${Date.now()}-${this.nextKey++}`;
    const pair: EditorPair = { key, id: null, word1: "", word2: "", tag_ids: [], committed: null, saved: null };
    this.set({
      pairsByKey: { ...this.state.pairsByKey, [key]: pair },
      browse: [key, ...this.state.browse],
      totalCount: this.state.totalCount + 1,
      confirmingPair: null,
    });
    return key;
  };

  enterPair = (key: string) => {
    this.focused = key;
    if (this.state.confirmingPair) this.set({ confirmingPair: null });
  };

  typeWord = (key: string, field: keyof Words, value: string) => {
    this.changePair(key, { [field]: value });
    const error = this.state.errors[key];
    if (error?.[field]) this.setError(key, { ...error, [field]: undefined });
  };

  /** The cursor left the card: a complete change is saved. An emptied word gets a message. (A new card that's still
   * empty goes away: `useLeaveEmpty`.) */
  leavePair = (key: string) => {
    if (this.focused === key) this.focused = null;
    this.commitPair(key);
    void this.reloadIfPending();
  };

  private commitPair(key: string): boolean {
    const pair = this.state.pairsByKey[key];
    if (!pair) return true;
    const words = { word1: pair.word1.trim(), word2: pair.word2.trim() };
    if (!words.word1 && !words.word2 && pair.id === null) return false;
    if (!words.word1 || !words.word2) {
      this.setError(key, {
        word1: words.word1 ? undefined : tr("Word 1 cannot be empty"),
        word2: words.word2 ? undefined : tr("Word 2 cannot be empty"),
      });
      return false;
    }
    this.changePair(key, { ...words, committed: words });
    const { general, canRetry } = this.state.errors[key] ?? {};
    this.setError(key, general && canRetry ? { general, canRetry, isRetrying: true } : null);
    this.savePair(key);
    return true;
  }

  /** Escape: back to what was there before. A new card goes away. */
  cancelPair = (key: string) => {
    const pair = this.state.pairsByKey[key];
    if (!pair) return;
    if (!pair.committed) this.discard(key);
    else {
      this.changePair(key, pair.committed);
      this.setError(key, null);
    }
  };

  /** Enter in the second word of a card that's still empty, or leaving that card. */
  discardIfEmpty = (key: string) => {
    const pair = this.state.pairsByKey[key];
    if (pair && !pair.committed && !pair.word1.trim() && !pair.word2.trim()) this.discard(key);
  };

  retryPair = (key: string) => {
    this.commitPair(key);
  };

  /** Ticks or unticks a tag, and saves that at once. A new card takes its tags along when it's saved. */
  toggleTag = (key: string, tagId: string) => {
    const pair = this.state.pairsByKey[key];
    if (!pair) return;
    const tag_ids = pair.tag_ids.includes(tagId) ? pair.tag_ids.filter((id) => id !== tagId) : [...pair.tag_ids, tagId];
    this.changePair(key, { tag_ids });
    if (this.cleanups > 0) this.retag.add(key);
    if (this.state.errors[key]?.general) this.setError(key, { ...this.state.errors[key], general: undefined });
    this.savePair(key);
  };

  /** Runs a card's saving loop, one at a time: a new pair is added once, and a later change never overtakes an earlier
   * one. A loop that's running looks for further changes before it ends. Its end is marked in the same moment as that
   * last look, so a change can't fall between the two. */
  private saveOnce(key: string, loop: (end: () => void) => Promise<void>) {
    if (this.saving.has(key)) return;
    this.changes++;
    let resolveEnd = () => {};
    this.saving.set(key, new Promise((resolve) => (resolveEnd = resolve)));
    void loop(() => {
      this.saving.delete(key);
      resolveEnd();
      void this.reloadIfPending();
    });
  }

  private savePair = (key: string) => this.saveOnce(key, (end) => this.runPairSaves(key, end));

  /** Brings the database up to what was committed. Only what was changed here is sent: the page can be hours old, and another
   * device may have changed the rest of the pair since. */
  private async runPairSaves(key: string, end: () => void) {
    try {
      for (;;) {
        const pair = this.state.pairsByKey[key];
        if (!pair?.committed || this.deleting.has(key)) return;
        const { committed, saved, tag_ids, id } = pair;

        let error: PostgrestError | null;
        if (id === null) {
          const ownId = this.idFor(key);
          ({ error } = await this.library.insertPair({ id: ownId, ...committed, tag_ids, user_id: this.userId }));
          if (!error) this.changePair(key, { id: ownId, saved: { ...committed, tag_ids } });
          else if (isStoredAlready(error)) {
            // With the words of an earlier try, which may have changed since: everything is written once more.
            this.retag.add(key);
            this.changePair(key, { id: ownId, saved: { word1: "", word2: "", tag_ids } });
            continue;
          } else if (!mayHaveArrived(error)) this.newIds.delete(key);
        } else {
          const words: Partial<Words> = {
            ...(committed.word1 !== saved!.word1 && { word1: committed.word1 }),
            ...(committed.word2 !== saved!.word2 && { word2: committed.word2 }),
          };
          const hasWords = Object.keys(words).length > 0;
          const isRetag = this.cleanups === 0 && this.retag.delete(key);
          const isTicked = !sameIds(tag_ids, saved!.tag_ids);
          let tagsNow = tag_ids;
          error = null;
          if (isTicked && !isRetag) {
            const { data, error: readError } = await this.library.fetchTagsOfPair(id);
            error = readError;
            const [row] = data ?? [];
            if (row) tagsNow = changedTags(row.tag_ids ?? [], saved!.tag_ids, tag_ids).filter((tagId) => !this.goneTags.has(tagId));
          }
          const changes = { ...words, ...((isTicked || isRetag) && { tag_ids: tagsNow }) };
          if (Object.keys(changes).length === 0) {
            if (this.state.errors[key]?.isRetrying) this.setError(key, null); // it worked this time
            return;
          }
          if (!error) ({ error } = await this.library.updatePair(id, changes));
          if (!error) {
            // Tags ticked while that was on its way are still to be saved, on top of what is stored now.
            const ticked = this.state.pairsByKey[key]?.tag_ids ?? tag_ids;
            const stored = tagsNow.filter((tagId) => !this.goneTags.has(tagId));
            this.changePair(key, { saved: { ...committed, tag_ids: stored }, tag_ids: changedTags(stored, tag_ids, ticked) });
          } else if ("tag_ids" in changes && !hasWords) {
            // A tick that couldn't be saved goes back.
            console.error("Error updating tags:", error);
            this.changePair(key, { tag_ids: saved!.tag_ids });
            this.setError(key, { general: tr("Failed to update tags. Please try again.") });
            continue; // words that were changed meanwhile are still to be saved
          }
        }

        if (error) {
          console.error("Error saving pair:", error);
          this.setError(key, {
            canRetry: true,
            general: isAccountFull(error)
              ? tr("Your library is full. It can hold {count} pairs.", { count: 25_000 })
              : id === null
                ? tr("Failed to add new pair. Please try again.")
                : tr("Failed to update pair. Please try again."),
          });
          return;
        }
      }
    } finally {
      end();
    }
  }

  askToDeletePair = (key: string) => {
    const pair = this.state.pairsByKey[key];
    if (!pair) return;
    // A card that was never saved has nothing to confirm.
    if (pair.id === null && !this.saving.has(key)) {
      this.discard(key);
      this.removeStray(key);
    } else this.set({ confirmingPair: key });
  };

  /** After a card without an id was taken away: deletes its row, should an earlier try have stored it. When that fails
   * it's tried again later (`saveComplete`). */
  private removeStray(...keys: string[]) {
    for (const key of keys) {
      const id = this.newIds.get(key);
      if (id) this.strays.add(id);
      this.newIds.delete(key);
    }
    if (this.strays.size === 0) return;
    const ids = [...this.strays];
    void this.library.deletePairs(ids).then(({ deletedIds }) => deletedIds.forEach((id) => this.strays.delete(id)));
  }

  cancelDelete = () => this.set({ confirmingPair: null, confirmingTag: null });

  deletePair = async (key: string) => {
    if (this.deleting.has(key) || !this.state.pairsByKey[key]) return;
    this.deleting.add(key);
    this.changes++;
    this.set({ confirmingPair: null });
    const bringBack = this.remove([key]);
    await this.saving.get(key);
    const pair = this.state.pairsByKey[key];
    const id = pair?.id;
    const { data, error } = id ? await this.library.deletePair(id) : { data: [], error: null };
    this.deleting.delete(key);
    if (error) {
      console.error("Error deleting pair:", error);
      this.undoNext = false;
      bringBack([key]);
      this.setError(key, { general: tr("Failed to delete pair. Please try again.") });
      // Words that weren't saved before are still to be.
      if (this.isUnsaved(this.state.pairsByKey[key])) this.savePair(key);
    } else {
      this.set({ pairsByKey: without(this.state.pairsByKey, key) });
      if (!id) this.removeStray(key);
      this.offerUndoOfPairs((data as Pair[] | null) ?? [], [pair], bringBack);
    }
    void this.reloadIfPending();
  };

  // ---- Selecting several pairs ----

  startSelecting = () => {
    this.finishPairs();
    this.set({ isSelecting: true, selected: [], confirmingPair: null });
  };

  stopSelecting = () => this.set({ isSelecting: false, selected: [] });

  toggleSelected = (key: string) => {
    const { selected } = this.state;
    this.set({ selected: selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key] });
  };

  deleteSelected = async () => {
    const keys = this.state.selected;
    if (keys.length === 0) return;
    keys.forEach((key) => this.deleting.add(key));
    this.changes++;
    const bringBack = this.remove(keys);
    this.set({ isSelecting: false, selected: [] });
    await Promise.all(keys.map((key) => this.saving.get(key)));
    const { pairsByKey } = this.state;
    const keyOfId = new Map(keys.flatMap((key) => (pairsByKey[key]?.id ? [[pairsByKey[key].id!, key] as const] : [])));
    const { error, deletedIds, rows } = await this.library.deletePairs([...keyOfId.keys()]);
    keys.forEach((key) => this.deleting.delete(key));
    const back = [...keyOfId].filter(([id]) => !deletedIds.includes(id)).map(([, key]) => key);
    const gone = keys.filter((key) => !back.includes(key));
    this.set({ pairsByKey: without(this.state.pairsByKey, ...gone) });
    this.removeStray(...gone.filter((key) => !pairsByKey[key]?.id));
    this.offerUndoOfPairs(rows, gone.map((key) => pairsByKey[key]), bringBack);
    if (error) {
      console.error("Error deleting pairs:", error);
      this.undoNext = false;
      bringBack(back);
      const failed = { general: tr("Failed to delete pair. Please try again.") };
      this.set({ errors: { ...this.state.errors, ...Object.fromEntries(back.map((key) => [key, failed])) } });
      for (const key of back) if (this.isUnsaved(this.state.pairsByKey[key])) this.savePair(key);
    }
    void this.reloadIfPending();
  };

  // ---- Undoing a deletion ----

  private offerUndo(text: string, undo: { restore: () => Promise<PostgrestError | null>; tagId?: string; addPairs?: (ids: string[]) => void }) {
    const id = this.nextKey++;
    this.undoing.set(id, undo);
    const undos = [...this.state.undos, { id, text, status: "ready" as const }];
    undos.slice(0, -MOST_UNDOS).forEach((old) => this.undoing.delete(old.id));
    this.set({ undos: undos.slice(-MOST_UNDOS) });
    if (this.undoNext) {
      this.undoNext = false;
      void this.undo(id);
    }
  }

  /** `rows` are the rows as they were in the database, `cards` what the page knew of them. */
  private offerUndoOfPairs(rows: Pair[], cards: EditorPair[], bringBack: (keys: string[]) => void) {
    if (rows.length === 0) {
      this.undoNext = false;
      return;
    }
    const text = rows.length === 1 ? tr("Deleted “{first} – {second}”", { first: rows[0].word1, second: rows[0].word2 }) : tr("Deleted {count} pairs", { count: rows.length });
    const cardOf = new Map(cards.filter(Boolean).map((card) => [card.id, card]));
    this.offerUndo(text, {
      restore: async () => {
        // A tag may have been deleted since. Should that be undone too, these pairs get it again with the others.
        const tags = new Set(this.state.tags.map((tag) => tag.id));
        const back = rows.map((row) => ({ ...row, tag_ids: (row.tag_ids ?? []).filter((id) => tags.has(id)) }));
        for (let from = 0; from < back.length; from += 500) {
          const { error } = await this.library.insertPairs(back.slice(from, from + 500));
          if (error && !isStoredAlready(error)) return error;
        }
        for (const { tagId, addPairs } of this.undoing.values()) {
          if (tagId) addPairs?.(rows.filter((row) => row.tag_ids?.includes(tagId)).map((row) => row.id));
        }
        this.changes++;
        const pairs = back.map((row) => {
          const card = cardOf.get(row.id);
          const stored = { ...loadedPair(row), key: card?.key ?? row.id };
          // Words that hadn't been saved when it was deleted are still to be.
          return card && this.isUnsaved(card) ? { ...card, saved: stored.saved, tag_ids: stored.tag_ids } : stored;
        });
        this.set({ pairsByKey: { ...this.state.pairsByKey, ...Object.fromEntries(pairs.map((pair) => [pair.key, pair])) } });
        bringBack(pairs.map((pair) => pair.key));
        for (const pair of pairs) if (this.isUnsaved(pair)) this.savePair(pair.key);
        return null;
      },
    });
  }

  /** Undoes the latest deletion, also one that the database hasn't confirmed yet. Says whether there was one. */
  undoLatest = (): boolean => {
    const latest = this.state.undos.at(-1);
    if (this.deleting.size > 0) this.undoNext = true;
    else if (latest) void this.undo(latest.id);
    return this.undoNext || latest !== undefined;
  };

  undo = async (id: number) => {
    const entry = this.undoing.get(id);
    const isBusy = this.state.undos.find((undo) => undo.id === id)?.status === "busy";
    if (!entry || isBusy) return;
    const setStatus = (status: Undo["status"]) =>
      this.set({ undos: this.state.undos.map((undo) => (undo.id === id ? { ...undo, status } : undo)) });
    setStatus("busy");
    const error = await entry.restore();
    if (error) {
      console.error("Error undoing a deletion:", error);
      setStatus("failed");
      return;
    }
    this.dismissUndo(id);
    if (this.state.tagUse) void this.loadTagUse();
  };

  dismissUndo = (id: number) => {
    this.undoing.delete(id);
    this.set({ undos: this.state.undos.filter((undo) => undo.id !== id) });
  };

  // ---- Search ----

  /** The last results stay until the new ones are there. */
  search = (query: string) => {
    clearTimeout(this.searchTimer);
    const version = ++this.searchVersion;
    if (!query.trim()) {
      this.set({ query, results: null, isSearching: false, searchFailed: false });
      void this.reloadIfPending();
      return;
    }
    this.set({ query, isSearching: true });
    this.searchTimer = setTimeout(async () => {
      const isOutdated = this.watchChanges();
      const found = await this.find(query, () => version === this.searchVersion);
      if (version !== this.searchVersion) return;
      if (found.error) {
        console.error("Error searching:", found.error);
        this.set({ results: [], isSearching: false, searchFailed: true });
        return;
      }
      const { pairsByKey, keys } = this.add(found.data as Pair[], this.state.pairsByKey, isOutdated());
      // One whose delete is on its way isn't shown again.
      this.set({
        pairsByKey,
        results: keys.filter((key) => !this.deleting.has(key)),
        isSearching: false,
        searchFailed: false,
      });
      void this.refreshIfPending();
    }, SEARCH_DELAY);
  };

  private async find(query: string, isWanted?: () => boolean) {
    const tags = await this.library.findTagIdsByName(query);
    if (tags.error) return tags;
    const ids = tags.data.map((tag) => tag.id);
    return this.library.searchPairs(query, ids, isWanted);
  }

  // ---- Import ----

  /** Shows imported pairs. More than a page of them isn't added to the list; it starts again from its first page. */
  addImported = (rows: Pair[]) => {
    if (rows.length > PAGE_SIZE) {
      this.reloadPending = true;
      this.changes++;
      void this.reloadIfPending();
      return;
    }
    const { pairsByKey, keys } = this.add(rows, this.state.pairsByKey);
    this.set({
      pairsByKey,
      browse: [...keys, ...this.state.browse],
      totalCount: this.state.totalCount + rows.length,
    });
  };

  /** A starter pack added or removed pairs and tags: the list and the tags are read again, as after a long import. What's
   * open and unsaved stays (a half-typed pair, a new tag without a name yet). */
  reloadAfterPacks = () => {
    if (this.state.status !== "ready") return;
    this.reloadPending = true;
    this.tagsPending = true;
    this.changes++;
    void this.reloadIfPending();
  };

  /** Waits while the cursor is in a card, there's a search, or something is being saved: each of those calls this again
   * when it ends. What changes while the page is on its way makes its answer out of date, and it's asked for again. */
  private async reloadIfPending() {
    const isBlocked = () => this.focused !== null || this.state.query !== "" || this.saving.size > 0 || this.deleting.size > 0;
    if (this.isReloading) return;
    while (this.reloadPending && !isBlocked()) {
      this.isReloading = true;
      const { changes } = this;
      const withTags = this.tagsPending;
      const [count, page, tags] = await Promise.all([
        this.library.countPairs(),
        this.library.fetchPairsPage(0, PAGE_SIZE - 1),
        withTags ? this.library.fetchTagsNewestFirst() : null,
      ]);
      this.isReloading = false;
      if (count.error || page.error || tags?.error) {
        console.error("Error showing the imported pairs:", count.error ?? page.error ?? tags?.error);
        this.reloadPending = false;
        this.tagsPending = false;
        this.set({ status: "failed" });
        return;
      }
      if (changes !== this.changes || isBlocked()) continue;
      this.reloadPending = false;
      if (tags?.data) {
        this.tagsPending = false;
        // A new tag that isn't saved yet stays on top, where it was being typed.
        this.set({ tags: [...this.state.tags.filter((tag) => tag.id === null), ...tags.data.map(loadedTag)] });
        if (this.state.tagUse) void this.loadTagUse();
      }
      this.showFirstPage(page.data, count.count ?? 0);
    }
    void this.refreshIfPending();
  }

  // ---- Tags ----

  private changeTag(key: string, changes: Partial<EditorTag>) {
    this.set({ tags: this.state.tags.map((tag) => (tag.key === key ? { ...tag, ...changes } : tag)) });
  }

  private setTagError(key: string, error: TagError | null) {
    const tagErrors = without(this.state.tagErrors, key);
    this.set({ tagErrors: error ? { ...tagErrors, [key]: error } : tagErrors });
  }

  get isAddingTag() {
    return this.state.tags.some((tag) => tag.committed === null);
  }

  addTag = (): string => {
    const existing = this.state.tags.find((tag) => tag.committed === null);
    if (existing) return existing.key;
    const key = `temp-${Date.now()}-${this.nextKey++}`;
    this.set({
      tags: [{ key, id: null, name: "", committed: null, saved: null }, ...this.state.tags],
      confirmingTag: null,
    });
    return key;
  };

  enterTag = () => {
    if (this.state.confirmingTag) this.set({ confirmingTag: null });
  };

  typeTag = (key: string, name: string) => {
    this.changeTag(key, { name });
    this.setTagError(key, null);
  };

  leaveTag = (key: string) => {
    this.commitTag(key);
  };

  private commitTag(key: string): boolean {
    const tag = this.state.tags.find((t) => t.key === key);
    if (!tag) return true;
    // Names are saved trimmed, and compared trimmed and ignoring case, so "Verbs " can't sit next to "Verbs".
    const name = tag.name.trim();
    if (!name) {
      if (tag.committed !== null) this.setTagError(key, { text: tr("Tag name cannot be empty."), isName: true });
      return false;
    }
    if (this.state.tags.some((other) => other.key !== key && sameName(other.name, name))) {
      this.setTagError(key, { text: tr("A tag with this name already exists."), isName: true });
      return false;
    }
    this.changeTag(key, { name, committed: name });
    const { text, canRetry } = this.state.tagErrors[key] ?? {};
    this.setTagError(key, text && canRetry ? { text, canRetry, isRetrying: true } : null);
    this.saveTag(key);
    return true;
  }

  cancelTag = (key: string) => {
    const tag = this.state.tags.find((t) => t.key === key);
    if (!tag) return;
    if (tag.committed === null) this.set({ tags: this.state.tags.filter((t) => t.key !== key) });
    else this.changeTag(key, { name: tag.committed });
    this.setTagError(key, null);
  };

  private saveTag = (key: string) => this.saveOnce(key, (end) => this.runTagSaves(key, end));

  private async runTagSaves(key: string, end: () => void) {
    try {
      for (;;) {
        const tag = this.state.tags.find((t) => t.key === key);
        if (!tag || tag.committed === null || this.deleting.has(key)) return;
        if (tag.committed === tag.saved) {
          if (this.state.tagErrors[key]?.isRetrying) this.setTagError(key, null); // it worked this time
          return;
        }
        const { id, committed } = tag;
        let error: PostgrestError | null;
        if (id === null) {
          const ownId = this.idFor(key);
          ({ error } = await this.library.insertTag(ownId, committed));
          if (!error) this.changeTag(key, { id: ownId, saved: committed });
          else if (isStoredAlready(error)) {
            this.changeTag(key, { id: ownId, saved: "" }); // under the name of an earlier try
            continue;
          }
        } else {
          ({ error } = await this.library.renameTag(id, committed));
          if (!error) this.changeTag(key, { saved: committed });
        }
        if (error) {
          console.error("Error saving tag:", error);
          this.setTagError(key, {
            canRetry: true,
            text: isAccountFull(error)
              ? tr("You can't add more tags. The limit is {count}.", { count: 200 })
              : id === null
                ? tr("Failed to add new tag. Please try again.")
                : tr("Failed to update tag. Please try again."),
          });
          return;
        }
      }
    } finally {
      end();
    }
  }

  askToDeleteTag = (key: string) => {
    const tag = this.state.tags.find((t) => t.key === key);
    if (!tag) return;
    if (tag.id === null && !this.saving.has(key)) {
      this.set({ tags: this.state.tags.filter((t) => t.key !== key) });
      this.setTagError(key, null);
      // An earlier try may have stored it, with only the answer lost.
      const triedId = this.newIds.get(key);
      if (triedId) this.library.deleteTag(triedId).then(({ error }) => error && console.error("Error deleting tag:", error));
    } else this.set({ confirmingTag: key });
  };

  deleteTag = async (key: string) => {
    if (this.deleting.has(key)) return;
    const before = this.state.tags;
    this.deleting.add(key);
    this.set({ confirmingTag: null });
    await this.saving.get(key);
    const tag = this.state.tags.find((t) => t.key === key);
    this.set({ tags: this.state.tags.filter((t) => t.key !== key) });
    const id = tag?.id;
    const { data, error } = id ? await this.library.deleteTag(id) : { data: [], error: null };
    this.deleting.delete(key);
    if (error) {
      console.error("Error deleting tag:", error);
      this.undoNext = false;
      const keys = putBack(
        this.state.tags.map((t) => t.key),
        before.map((t) => t.key),
        [key],
      );
      const byKey = new Map([...this.state.tags, tag!].map((t) => [t.key, t]));
      this.set({ tags: keys.map((k) => byKey.get(k)!) });
      this.setTagError(key, { text: tr("Failed to delete tag. Please try again.") });
      return;
    }
    if (!id) {
      this.undoNext = false;
      return;
    }
    this.goneTags.add(id);
    const drop = (ids: string[]) => ids.filter((tagId) => tagId !== id);
    this.set({
      pairsByKey: Object.fromEntries(
        Object.entries(this.state.pairsByKey).map(([pairKey, pair]) => [
          pairKey,
          pair.tag_ids.includes(id)
            ? { ...pair, tag_ids: drop(pair.tag_ids), saved: pair.saved && { ...pair.saved, tag_ids: drop(pair.saved.tag_ids) } }
            : pair,
        ]),
      ),
    });
    const cleanup = this.rewriteTags(async () => {
      const { ids, error: cleanupError } = await this.library.removeTagFromAllPairs(id);
      if (cleanupError) console.error("Error updating pairs after tag deletion:", cleanupError);
      return ids;
    });
    const [row] = (data as Tag[] | null) ?? [];
    if (row) this.offerUndoOfTag(row, tag!, before, cleanup);
    await cleanup;
  };

  /** Runs something that writes the tags of many pairs. Pairs whose tags are ticked meanwhile are written once more after
   * it: it wrote their tags as they were when it started. */
  private async rewriteTags<Result>(write: () => Promise<Result>): Promise<Result> {
    this.cleanups++;
    const result = await write();
    if (--this.cleanups === 0) this.retag.forEach((pairKey) => this.savePair(pairKey));
    return result;
  }

  private offerUndoOfTag(row: Tag, tag: EditorTag, before: EditorTag[], cleanup: Promise<string[]>) {
    const broughtBack: string[] = [];
    this.offerUndo(tr("Deleted the tag “{name}”", { name: row.name }), {
      tagId: row.id,
      addPairs: (ids) => void broughtBack.push(...ids),
      restore: async () => {
        const ids = [...(await cleanup), ...broughtBack];
        const { error } = await this.library.restoreTag(row);
        if (error && !isStoredAlready(error)) return error;
        this.goneTags.delete(row.id);
        return this.rewriteTags(async () => {
          const failed = await this.library.addTagToPairs(ids, row.id);
          if (failed) return failed;
          const has = new Set(ids);
          const add = (tagIds: string[]) => (tagIds.includes(row.id) ? tagIds : [...tagIds, row.id]);
          const keys = putBack(
            this.state.tags.map((t) => t.key),
            before.map((t) => t.key),
            [tag.key],
          );
          const byKey = new Map([...this.state.tags, { ...loadedTag(row), key: tag.key }].map((t) => [t.key, t]));
          this.changes++;
          this.set({
            tags: keys.map((k) => byKey.get(k)!),
            pairsByKey: Object.fromEntries(
              Object.entries(this.state.pairsByKey).map(([key, pair]) => [
                key,
                pair.id && has.has(pair.id)
                  ? { ...pair, tag_ids: add(pair.tag_ids), saved: pair.saved && { ...pair.saved, tag_ids: add(pair.saved.tag_ids) } }
                  : pair,
              ]),
            ),
          });
          return null;
        });
      },
    });
  }

  /** Counts how many pairs have each tag, when the Tags section opens. Ticks that are still being saved count too. */
  loadTagUse = async () => {
    const version = ++this.tagUseVersion;
    while (this.saving.size > 0) await Promise.all(this.saving.values());
    const { data, error } = await this.library.countTagUse();
    if (version !== this.tagUseVersion) return;
    if (error) console.error("Error counting the pairs of each tag:", error);
    this.set({ tagUse: data });
  };

  // ---- Finishing what's open ----

  /** Saves every complete change, puts emptied words back, and takes away a new card that isn't complete. */
  private finishPairs() {
    this.focused = null;
    for (const pair of Object.values(this.state.pairsByKey)) {
      if (this.deleting.has(pair.key)) continue;
      const isOpen = !pair.committed || !sameWords(pair, pair.committed) || this.state.errors[pair.key]?.canRetry;
      if (isOpen && !this.commitPair(pair.key)) this.cancelPair(pair.key);
    }
  }

  private finishTags() {
    for (const tag of this.state.tags) {
      const isOpen = tag.name !== tag.committed || this.state.tagErrors[tag.key]?.canRetry;
      if (isOpen && !this.commitTag(tag.key)) this.cancelTag(tag.key);
    }
  }

  /** Leaving the Words or the Tags section: its open cards are finished, so no empty one is left behind. `keepOpen` leaves
   * unfinished ones as they are. */
  leaveSection = (section: "words" | "tags", { keepOpen = false } = {}) => {
    if (keepOpen) this.saveComplete();
    else if (section === "words") this.finishPairs();
    else this.finishTags();
    this.set({ confirmingPair: null, confirmingTag: null, isSelecting: false, selected: [] });
  };

  /** The page is being left or hidden: what's complete is saved, the rest stays as it is. */
  saveComplete = () => {
    this.removeStray();
    for (const pair of Object.values(this.state.pairsByKey)) {
      const isOpen = !sameWords(pair, pair.committed) || this.state.errors[pair.key]?.canRetry;
      if (isOpen && !this.deleting.has(pair.key) && pair.word1.trim() && pair.word2.trim()) this.commitPair(pair.key);
    }
    for (const tag of this.state.tags) {
      const isOpen = tag.name !== tag.committed || this.state.tagErrors[tag.key]?.canRetry;
      if (isOpen && tag.name.trim()) this.commitTag(tag.key);
    }
  };

  /** Whether closing the page now would lose something. */
  get hasUnsaved() {
    return this.saving.size > 0 || this.deleting.size > 0 || this.cleanups > 0;
  }

  dispose = () => {
    clearTimeout(this.searchTimer);
    this.saveComplete();
  };
}
