// Starter packs, as in the app (`Starter/StarterPack.swift`; the rules for porting are in the iOS repo's
// docs/starter-packs.md, "Contract for web and Android"). One table, `public/starter/Everyday.tsv`, the app's own file:
// 200 everyday concepts in 10 topics and 12 languages, for any of the 132 directions. Adding a pack writes ordinary
// pairs and tags; nothing about packs is in the database.
//
// Which rows a pack made is remembered in this browser only (`pl-starter-origins`, per library): removing a pack never
// goes by text. Another browser or device sees those pairs as the person's own, which is the safe side: they can be
// changed or deleted one by one there, but not removed as a pack.
import type { Pair, Tag } from "@/constants";
import { newId } from "@/data/ids";
import type { Library } from "@/data/library";
import { isAccountFull } from "@/data/limits";
import { tr } from "@/i18n/I18n";
import { msg } from "@/i18n/translate";
import { creationTimes, identity, libraryFull, MAX_LIBRARY } from "@/utils/fileUtils";

export const STARTER_LANGUAGES = ["en", "de", "es", "fr", "pt-BR", "it", "nl", "pl", "tr", "uk", "ja", "ko"] as const;
export const STARTER_TOPICS = ["food", "home", "people", "verbs", "adjectives", "travel", "time", "nature", "town", "phrases"] as const;
export type Topic = (typeof STARTER_TOPICS)[number];

/** The topics as the Starter packs sheet and the Everyday words page name them. (Their tags have shorter names:
 * `topicTagName`.) */
export const TOPIC_TITLES: Record<Topic, string> = {
  food: msg("Food and drinks"),
  home: msg("Around the house"),
  people: msg("People and family"),
  verbs: msg("Common verbs"),
  adjectives: msg("Adjectives"),
  travel: msg("Travel"),
  time: msg("Time and numbers"),
  nature: msg("Animals and nature"),
  town: msg("Around town"),
  phrases: msg("Everyday phrases"),
};

/** The direction: the words someone knows on the left, the ones they learn on the right. */
export interface Pack {
  known: string;
  learning: string;
}

export interface Entry {
  /** The concept's id in the table. It never changes, even if a word is corrected. */
  id: string;
  topic: string;
  first: string;
  second: string;
}

/** The table's rows without its header: id, topic, then a word per language. */
export type Table = string[][];

/** Read by header, tabs only, nothing changed: articles, accents and capitals stay as they are. (Never through the list
 * import, which capitalises.) A table that isn't whole is no table. */
export function parseTable(text: string): Table {
  const rows = text.split(/\r?\n/).filter((line) => line !== "").map((line) => line.split("\t"));
  const header = ["id", "topic", ...STARTER_LANGUAGES];
  if (rows.length < 2 || rows[0].join("\t") !== header.join("\t")) return [];
  if (rows.some((row) => row.length !== header.length)) return [];
  return rows.slice(1);
}

let loading: Promise<Table> | null = null;

/** The table, fetched once per visit. Rejects when it can't be had (offline, say), and tries again next time. */
export function loadTable(): Promise<Table> {
  loading ??= fetch("/starter/Everyday.tsv")
    .then((response) => {
      if (!response.ok) throw new Error(`Starter table: ${response.status}`);
      return response.text();
    })
    .then((text) => {
      const table = parseTable(text);
      if (table.length === 0) throw new Error("Starter table: not readable");
      return table;
    })
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

export const samePack = (a: Pack, b: Pack) => a.known === b.known && a.learning === b.learning;

export function entriesOf(table: Table, pack: Pack): Entry[] {
  const a = STARTER_LANGUAGES.indexOf(pack.known as (typeof STARTER_LANGUAGES)[number]);
  const b = STARTER_LANGUAGES.indexOf(pack.learning as (typeof STARTER_LANGUAGES)[number]);
  if (a < 0 || b < 0 || a === b) return [];
  return table.map((row) => ({ id: row[0], topic: row[1], first: row[a + 2], second: row[b + 2] }));
}

/** The tag every pair of a direction gets: "EN → DE". */
export const directionTagName = (pack: Pack) => `${pack.known.toUpperCase()} → ${pack.learning.toUpperCase()}`;

/** The topics' names as tags, in English. Translations are under `starter.tag.<topic>`, each short enough for a tag
 * (15 characters), which the topics' titles on the sheet needn't be. */
const TOPIC_TAGS: Record<Topic, string> = {
  food: "Food and drinks",
  home: "Household",
  people: "People & family",
  verbs: "Common verbs",
  adjectives: "Adjectives",
  travel: "Travel",
  time: "Time & numbers",
  nature: "Nature",
  town: "Around town",
  phrases: "Phrases",
};

/** The tag a topic's pairs get, in the page's language. */
export function topicTagName(topic: string) {
  const key = `starter.tag.${topic}`;
  const found = tr(key);
  return found === key ? (TOPIC_TAGS[topic as Topic] ?? topic) : found;
}

// What this browser remembers

interface TopicTag {
  topic: string;
  id: string;
  name: string;
}

/** The receipt of a pair a pack made here: which pack and concept, its words then, and the tags it was given, under the
 * names they had. */
export interface Origin {
  known: string;
  learning: string;
  concept: string;
  first: string;
  second: string;
  tagId: string;
  tagName: string;
  topicTag: TopicTag;
}

interface Receipts {
  /** By pair id. */
  origins: Record<string, Origin>;
  /** Tags a pack created (not ones it found and reused). Removing a pack deletes only these, once nothing uses them. A
   * deleted tag stays listed, so undoing its deletion gives back a tag that's still the pack's. */
  tags: string[];
}

const RECEIPTS_KEY = "pl-starter-origins";
const noReceipts = (): Receipts => ({ origins: {}, tags: [] });

function readAll(): Record<string, Receipts> {
  try {
    const stored = globalThis.localStorage?.getItem(RECEIPTS_KEY);
    const all = stored ? (JSON.parse(stored) as Record<string, Receipts>) : {};
    return all && typeof all === "object" ? all : {};
  } catch {
    return {};
  }
}

/** The receipts of one library: the account's id, or "local". */
export function readReceipts(userId: string): Receipts {
  const found = readAll()[userId];
  return { origins: { ...(found?.origins ?? {}) }, tags: [...(found?.tags ?? [])] };
}

function writeReceipts(userId: string, receipts: Receipts) {
  try {
    const all = readAll();
    if (Object.keys(receipts.origins).length + receipts.tags.length === 0) delete all[userId];
    else all[userId] = receipts;
    globalThis.localStorage?.setItem(RECEIPTS_KEY, JSON.stringify(all));
  } catch {
    // Without storage nothing is remembered, and every pair is the person's own.
  }
}

function changeReceipts(userId: string, change: (receipts: Receipts) => boolean | void) {
  const receipts = readReceipts(userId);
  if (change(receipts) !== false) writeReceipts(userId, receipts);
}

const packTagIds = (origin: Origin) => [origin.tagId, origin.topicTag.id];

/** A library that keeps the receipts in step with what's done to its pairs, whoever does it (the editor, an import,
 * undo). A pair stays the pack's while only the pack's own tags are on it: one unticked, ticked again or deleted is fine.
 * A changed word or a tag of the person's own makes it theirs for good, also when the words are changed back, and so
 * does deleting it, even if the deletion is undone. */
export function withReceipts(library: Library): Library {
  const { userId } = library;
  const forget = (ids: string[]) =>
    changeReceipts(userId, (receipts) => {
      const known = ids.filter((id) => id in receipts.origins);
      known.forEach((id) => delete receipts.origins[id]);
      return known.length > 0;
    });
  return {
    ...library,
    updatePair: (id, fields) => {
      changeReceipts(userId, (receipts) => {
        const origin = receipts.origins[id];
        if (!origin) return false;
        const words = (fields.word1 ?? origin.first) !== origin.first || (fields.word2 ?? origin.second) !== origin.second;
        const tags = (fields.tag_ids ?? []).some((tagId) => !packTagIds(origin).includes(tagId));
        if (!words && !tags) return false;
        delete receipts.origins[id];
      });
      return library.updatePair(id, fields);
    },
    addTagToPairs: (ids, tagId) => {
      changeReceipts(userId, (receipts) => {
        const theirs = ids.filter((id) => receipts.origins[id] && !packTagIds(receipts.origins[id]).includes(tagId));
        theirs.forEach((id) => delete receipts.origins[id]);
        return theirs.length > 0;
      });
      return library.addTagToPairs(ids, tagId);
    },
    deletePair: (id) =>
      Promise.resolve(library.deletePair(id)).then((answer) => {
        if (!answer.error) forget([id]);
        return answer;
      }),
    deletePairs: (ids) =>
      Promise.resolve(library.deletePairs(ids)).then((answer) => {
        forget(answer.deletedIds);
        return answer;
      }),
    deleteAllPairs: () =>
      Promise.resolve(library.deleteAllPairs()).then((answer) => {
        if (!answer.error) changeReceipts(userId, (receipts) => void (receipts.origins = {}));
        return answer;
      }),
  };
}

// Rules

const nameKey = (name: string) => name.trim().toLowerCase();

/** The pairs of a pack that can be removed as the pack's: made here by this pack, the words unchanged, no category, and
 * no tags but the pack's own, each still under its name or gone. */
export function removable(pack: Pack, entries: Entry[], pairs: Pair[], tags: Tag[], receipts: Receipts): Pair[] {
  const entryOf = new Map(entries.map((entry) => [entry.id, entry]));
  const nameOf = new Map(tags.map((tag) => [tag.id, tag.name]));
  return pairs.filter((pair) => {
    const origin = receipts.origins[pair.id];
    if (!origin || !samePack(origin, pack)) return false;
    const entry = entryOf.get(origin.concept);
    if (!entry || entry.topic !== origin.topicTag.topic) return false;
    if (pair.word1 !== entry.first || pair.word2 !== entry.second || (pair as { category?: string | null }).category) return false;
    const named = new Map([
      [origin.tagId, origin.tagName],
      [origin.topicTag.id, origin.topicTag.name],
    ]);
    return (pair.tag_ids ?? []).every((id) => named.has(id) && (!nameOf.has(id) || nameOf.get(id) === named.get(id)));
  });
}

export interface SavedTopic {
  topic: string;
  ids: string[];
}

/** The removable pairs by topic, in the pack's order of topics. */
export function savedTopics(entries: Entry[], pairs: Pair[]): SavedTopic[] {
  const topicOf = new Map(entries.map((entry) => [identity({ word1: entry.first, word2: entry.second }), entry.topic]));
  const byTopic = new Map<string, string[]>();
  for (const pair of pairs) {
    const topic = topicOf.get(identity(pair));
    if (topic) byTopic.set(topic, [...(byTopic.get(topic) ?? []), pair.id]);
  }
  return STARTER_TOPICS.flatMap((topic) => (byTopic.has(topic) ? [{ topic, ids: byTopic.get(topic)! }] : []));
}

/** How a pack stands in a library: which concepts are there already (whoever added them, by their words, as an import
 * tells), and which pairs can be removed as the pack's. */
export async function packState(library: Library, table: Table, pack: Pack) {
  const [pairs, tags] = await Promise.all([library.fetchAllPairs(), library.fetchTags()]);
  if (pairs.error || tags.error) return { error: pairs.error ?? tags.error, ok: false as const };
  const entries = entriesOf(table, pack);
  const known = new Set(pairs.data.map(identity));
  const inLibrary = new Set(entries.filter((entry) => known.has(identity({ word1: entry.first, word2: entry.second }))).map((entry) => entry.id));
  // Receipts of pairs that are gone (deleted elsewhere) are let go here, where the whole library is at hand.
  const there = new Set(pairs.data.map((pair) => pair.id));
  changeReceipts(library.userId, (receipts) => {
    const gone = Object.keys(receipts.origins).filter((id) => !there.has(id));
    gone.forEach((id) => delete receipts.origins[id]);
    return gone.length > 0;
  });
  return {
    ok: true as const,
    inLibrary,
    removable: removable(pack, entries, pairs.data, tags.data, readReceipts(library.userId)),
    pairs: pairs.data,
    tags: tags.data,
  };
}

const BATCH = 500;

/** Adds the chosen concepts that aren't in the library yet, with a tag for the direction ("EN → DE") and one for each
 * topic. A tag with that name is reused, whoever made it (ignoring capitals and spaces around it), so adding, removing
 * and adding again never makes "EN → DE 2". Everything is checked against the library as it is now. */
export async function addStarter(library: Library, table: Table, pack: Pack, concepts: Set<string>): Promise<{ added: Pair[]; error: string | null }> {
  const failed = (error: unknown, added: Pair[] = []) => {
    console.error("Starter pack:", error);
    const full = isAccountFull(error as Parameters<typeof isAccountFull>[0]);
    return { added, error: full ? libraryFull() : tr("Failed to import pairs. Please try again.") };
  };
  const [pairs, tags] = await Promise.all([library.fetchAllPairs(), library.fetchTags()]);
  if (pairs.error || tags.error) return failed(pairs.error ?? tags.error);

  const known = new Set(pairs.data.map(identity));
  const entries = entriesOf(table, pack).filter((entry) => {
    const words = identity({ word1: entry.first, word2: entry.second });
    if (!concepts.has(entry.id) || known.has(words)) return false;
    known.add(words);
    return true;
  });
  if (entries.length === 0) return { added: [], error: null };
  if (pairs.data.length + entries.length > MAX_LIBRARY) return { added: [], error: libraryFull() };

  const idByName = new Map(tags.data.map((tag) => [nameKey(tag.name), tag]));
  const created: string[] = [];
  const tagNamed = async (name: string) => {
    const found = idByName.get(nameKey(name));
    if (found) return found;
    const id = newId();
    const { data, error } = await library.insertTag(id, name);
    if (error) throw error;
    const tag = data[0] ?? ({ id, name, user_id: library.userId } as Tag);
    idByName.set(nameKey(name), tag);
    created.push(tag.id);
    return tag;
  };

  const added: Pair[] = [];
  try {
    const direction = await tagNamed(directionTagName(pack));
    const topicTags = new Map<string, TopicTag>();
    for (const topic of new Set(entries.map((entry) => entry.topic))) {
      const tag = await tagNamed(topicTagName(topic));
      topicTags.set(topic, { topic, id: tag.id, name: tag.name });
    }
    // Written down before the pairs: a tag the pack made is the pack's even if saving the pairs then fails.
    changeReceipts(library.userId, (receipts) => void (receipts.tags = [...new Set([...receipts.tags, ...created])]));

    const times = creationTimes(entries.length, pairs.data);
    const rows = entries.map((entry, i) => ({
      id: newId(),
      word1: entry.first,
      word2: entry.second,
      tag_ids: [direction.id, topicTags.get(entry.topic)!.id],
      user_id: library.userId,
      created_at: times[i],
    }));
    for (let from = 0; from < rows.length; from += BATCH) {
      const batch = rows.slice(from, from + BATCH);
      const { error } = await library.insertPairs(batch);
      if (error) throw error;
      changeReceipts(library.userId, (receipts) => {
        batch.forEach((row, i) => {
          const entry = entries[from + i];
          receipts.origins[row.id] = {
            ...pack,
            concept: entry.id,
            first: entry.first,
            second: entry.second,
            tagId: direction.id,
            tagName: direction.name,
            topicTag: topicTags.get(entry.topic)!,
          };
        });
      });
      added.push(...batch);
    }
    return { added, error: null };
  } catch (error) {
    return failed(error, added);
  }
}

/** Removes the confirmed pairs that are still the pack's at this moment, and the tags a pack made that nothing uses any
 * more. A tag that was there before and only reused stays, even when empty. */
export async function removeStarter(library: Library, table: Table, pack: Pack, confirmed: Set<string>): Promise<{ count: number; error: string | null }> {
  const sorry = tr("Couldn’t remove the pack. Try again.");
  const state = await packState(library, table, pack);
  if (!state.ok) return { count: 0, error: sorry };
  const rows = state.removable.filter((pair) => confirmed.has(pair.id));
  if (rows.length === 0) return { count: 0, error: null };

  const { error, deletedIds } = await library.deletePairs(rows.map((pair) => pair.id));
  const deleted = new Set(deletedIds);
  changeReceipts(library.userId, (receipts) => void deletedIds.forEach((id) => delete receipts.origins[id]));
  if (deleted.size > 0) {
    const stillUsed = new Set(state.pairs.filter((pair) => !deleted.has(pair.id)).flatMap((pair) => pair.tag_ids ?? []));
    const exists = new Set(state.tags.map((tag) => tag.id));
    const packMade = new Set(readReceipts(library.userId).tags);
    const freed = new Set(rows.filter((pair) => deleted.has(pair.id)).flatMap((pair) => pair.tag_ids ?? []));
    for (const tagId of freed) {
      if (stillUsed.has(tagId) || !packMade.has(tagId) || !exists.has(tagId)) continue;
      const gone = await library.deleteTag(tagId);
      if (gone.error) console.error("Starter pack tag:", gone.error);
    }
  }
  if (error) console.error("Starter pack:", error);
  return { count: deleted.size, error: error ? sorry : null };
}
