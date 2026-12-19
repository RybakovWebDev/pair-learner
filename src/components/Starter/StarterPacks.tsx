"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { LazyMotion } from "framer-motion";
import { Check, ChevronDown, Minus, Play, Trash2, X } from "react-feather";

import styles from "./Starter.module.css";

import ActionButton from "../ActionButton";
import ConfirmDialog from "../ConfirmDialog";
import PairList from "../PairList";
import { SectionCard, SectionNote, SectionRow } from "../Section";
import SegmentSwitch from "../SegmentSwitch";
import Sheet from "../Sheet";

import { rowCountOptions, type Pair } from "@/constants";
import type { Library } from "@/data/library";
import {
  addStarter,
  directionTagName,
  entriesOf,
  loadTable,
  packState,
  removeStarter,
  samePack,
  savedTopics,
  STARTER_LANGUAGES,
  STARTER_TOPICS,
  type Entry,
  type Pack,
  type Table,
  type Topic,
} from "@/data/starter";
import { MINIMUM_PAIRS } from "@/game/learnScreen";
import { useGameOptions } from "@/hooks/useGameOptions";
import { readPersisted, writePersisted } from "@/hooks/usePersistentState";
import { useI18n } from "@/i18n/I18n";
import { msg } from "@/i18n/translate";

const loadFeatures = () => import("../../features").then((res) => res.default);

/** The direction last chosen, kept apart from the page's language and from any account (the app's keys). */
const KNOWN_KEY = "pl-starter-known";
const LEARNING_KEY = "pl-starter-learning";

/** The topics as the sheet names them. (Their tags have shorter names: `topicTagName`.) */
const TOPIC_TITLES: Record<Topic, string> = {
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

const isLanguage = (code: string) => (STARTER_LANGUAGES as readonly string[]).includes(code);

/** The page's language as the one that's known, and English to learn (German for an English page), unless a direction
 * was chosen before. */
function startingPack(lang: string): Pack {
  const fallbackKnown = isLanguage(lang) ? lang : "en";
  const known = readPersisted(KNOWN_KEY, fallbackKnown);
  const learning = readPersisted(LEARNING_KEY, known === "en" ? "de" : "en");
  if (known === learning || !isLanguage(known) || !isLanguage(learning)) {
    return { known: fallbackKnown, learning: fallbackKnown === "en" ? "de" : "en" };
  }
  return { known, learning };
}

interface PackStanding {
  pack: Pack;
  /** Concepts whose pair is in the library already, whoever added it: they can't be picked. */
  inLibrary: Set<string>;
  /** Pairs this browser added from the pack that are still unchanged: the only ones "Added" lists and removes. */
  removable: Pair[];
}

interface StarterPacksProps {
  isOpen: boolean;
  library: Library;
  onClose: () => void;
  onChanged: () => void;
}

/** Starter packs (the app's `PackBrowser`): "Everyday essentials", 200 pairs in 10 topics for any two of the twelve
 * languages. Browse ticks topics or single pairs, to try on a board without saving or to add to the library; pairs that
 * are there already can't be ticked. "Added" lists what this browser added and can take out again. */
function StarterPacks({ isOpen, library, onClose, onChanged }: StarterPacksProps) {
  const { t, lang } = useI18n();
  const [table, setTable] = useState<Table | null>(null);
  const [pack, setPack] = useState<Pack>(() => startingPack(lang));
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [standing, setStanding] = useState<PackStanding | null>(null);
  const [managing, setManaging] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removal, setRemoval] = useState<{ title: string; ids: string[] } | null>(null);

  useEffect(() => {
    let isCurrent = true;
    loadTable()
      .then((loaded) => {
        if (!isCurrent) return;
        setTable(loaded);
        setSelected(new Set(loaded.map((row) => row[0]))); // everything ticked to begin with
      })
      .catch(() => isCurrent && setNotice({ text: t("Starter packs could not be loaded. Check your connection and try again."), isError: true }));
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per opening
  }, []);

  /** How a direction stands in the library now, or null when the library can't be read. */
  const standingOf = useCallback(
    async (direction: Pack): Promise<PackStanding | null> => {
      if (!table) return null;
      const state = await packState(library, table, direction);
      return state.ok ? { pack: direction, inLibrary: state.inLibrary, removable: state.removable } : null;
    },
    [library, table],
  );

  const show = (next: PackStanding | null) => {
    if (next) setStanding(next);
    else setNotice({ text: t("Your word pairs could not be loaded."), isError: true });
    return next;
  };

  // For each direction: how it stands in the library. With pairs of it added here, "Added" shows first.
  useEffect(() => {
    if (!table) return;
    let isCurrent = true;
    void standingOf(pack).then((next) => {
      if (!isCurrent) return;
      if (next) {
        setStanding(next);
        setManaging(next.removable.length > 0);
      } else setNotice({ text: t("Your word pairs could not be loaded."), isError: true });
    });
    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` is new on each render
  }, [pack, standingOf, table]);

  const entries = useMemo(() => (table ? entriesOf(table, pack) : []), [table, pack]);
  const isCurrent = standing !== null && samePack(standing.pack, pack);
  const taken = isCurrent ? standing.inLibrary : new Set<string>();
  const removable = isCurrent ? standing.removable : [];
  const available = entries.filter((entry) => !taken.has(entry.id));
  const chosen = available.filter((entry) => selected?.has(entry.id));
  const inLibrary = removable.length > 0;
  const showsAdded = inLibrary && managing;

  const choose = (side: keyof Pack, code: string) => {
    const other = side === "known" ? "learning" : "known";
    // Choosing the other side's language swaps the two. Both ends are kept, also one that was only a default so far.
    const next = { [side]: code, [other]: code === pack[other] ? pack[side] : pack[other] } as unknown as Pack;
    writePersisted(KNOWN_KEY, next.known);
    writePersisted(LEARNING_KEY, next.learning);
    setNotice(null);
    setPack(next);
  };

  const toggle = (ids: string[], on: boolean) =>
    setSelected((before) => {
      const next = new Set(before);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const add = async () => {
    if (!table || busy) return;
    setBusy(true);
    setNotice(null);
    const result = await addStarter(library, table, pack, new Set(chosen.map((entry) => entry.id)));
    if (result.added.length > 0) onChanged();
    const next = show(await standingOf(pack));
    setBusy(false);
    if (result.error) return setNotice({ text: result.error, isError: true });
    // Another tab or device may have added them meanwhile: then nothing is new.
    setNotice({
      text:
        result.added.length === 0
          ? t("These pairs are already in your words.")
          : t("Success! Imported {count} pairs.", { count: result.added.length }),
    });
    if (next) setManaging(next.removable.length > 0);
  };

  const remove = async () => {
    if (!table || !removal || busy) return;
    setBusy(true);
    const result = await removeStarter(library, table, pack, new Set(removal.ids));
    if (result.count > 0) onChanged();
    const next = show(await standingOf(pack));
    setBusy(false);
    setRemoval(null);
    if (result.error) return setNotice({ text: result.error, isError: true });
    setNotice({ text: t("Deleted {count} pairs", { count: result.count }) });
    if (next && next.removable.length === 0) setManaging(false);
  };

  const languageName = useMemo(() => {
    let names: Intl.DisplayNames | null = null;
    try {
      names = new Intl.DisplayNames([lang], { type: "language" });
    } catch {}
    return (code: string) => {
      const name = names?.of(code) ?? code;
      return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
    };
  }, [lang]);

  const picker = (side: keyof Pack, label: string) => (
    <SectionRow dense>
      <label className={styles.picker}>
        <span>{label}</span>
        <span className={styles.select}>
          <select value={pack[side]} onChange={(e) => choose(side, e.target.value)}>
            {STARTER_LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {languageName(code)}
              </option>
            ))}
          </select>
          <ChevronDown size={18} aria-hidden='true' />
        </span>
      </label>
    </SectionRow>
  );

  const added = (one: boolean) => {
    // "Added" on one pair, and for a whole topic or the tab (a plural in some languages): the app's two texts.
    const key = one ? "starter.added.pair" : "starter.added.pairs";
    const found = t(key);
    return found === key ? "Added" : found;
  };

  const footer =
    isPlaying ? (
      <div className={styles.actions}>
        <button type='button' className={styles.main} onClick={() => setIsPlaying(false)}>
          {t("Stop")}
        </button>
      </div>
    ) : !showsAdded && available.length > 0 ? (
      <div className={styles.actions}>
        <button type='button' className={styles.second} onClick={() => setIsPlaying(true)} disabled={chosen.length < MINIMUM_PAIRS}>
          <Play size={18} />
          <span className={styles.steady}>{`${t("Try pairs")} (${chosen.length})`}</span>
        </button>
        <button type='button' className={styles.main} onClick={() => void add()} disabled={!isCurrent || chosen.length === 0 || busy}>
          <span className={styles.steady}>{`${t("Add to my words")} (${chosen.length})`}</span>
        </button>
      </div>
    ) : undefined;

  return (
    <>
      <Sheet isOpen={isOpen} title={isPlaying ? t("Try pairs") : t("Starter packs")} busy={busy} footer={footer} onClose={onClose}>
        {isPlaying ? (
          <Practice entries={chosen} />
        ) : (
          <>
            <SectionCard>
              {picker("known", t("I know"))}
              {picker("learning", t("I’m learning"))}
            </SectionCard>

            {inLibrary && (
              <SegmentSwitch
                kind='tabs'
                label={t("Starter packs")}
                options={[
                  { value: "browse", title: t("Browse") },
                  { value: "added", title: added(false) },
                ]}
                value={managing ? "added" : "browse"}
                onChange={(next) => {
                  setManaging(next === "added");
                  setNotice(null);
                }}
              />
            )}

            <div aria-live='polite' className={styles.status}>
              {notice && (
                <SectionCard>
                  <div className={styles.notice}>
                    <p className={notice.isError ? styles.error : undefined}>{notice.text}</p>
                    <button type='button' aria-label={t("Close")} onClick={() => setNotice(null)}>
                      <X size={20} />
                    </button>
                  </div>
                </SectionCard>
              )}
            </div>

            {showsAdded ? (
              <>
                <SectionCard>
                  <SectionRow>
                    <div>
                      <p className={styles.title}>{t("{count} pairs", { count: removable.length })}</p>
                      <SectionNote>
                        {t("Only unchanged pairs you added from Starter packs are removed. Pairs you edited and your own words stay.")}
                      </SectionNote>
                    </div>
                  </SectionRow>
                  {savedTopics(entries, removable).map((group) => (
                    <SectionRow dense key={group.topic}>
                      <div className={styles.savedTopic}>
                        <div>
                          <p className={styles.title}>{t(TOPIC_TITLES[group.topic as Topic])}</p>
                          <p className={styles.count}>{t("{count} pairs", { count: group.ids.length })}</p>
                        </div>
                        <button
                          type='button'
                          className={styles.trash}
                          aria-label={`${t("Delete")} ${t(TOPIC_TITLES[group.topic as Topic])}`}
                          onClick={() => setRemoval({ title: t(TOPIC_TITLES[group.topic as Topic]), ids: group.ids })}
                        >
                          <Trash2 size={20} />
                        </button>
                      </div>
                    </SectionRow>
                  ))}
                </SectionCard>
                <ActionButton
                  icon={<Trash2 size={20} />}
                  danger
                  onClick={() => setRemoval({ title: t("Everyday essentials"), ids: removable.map((pair) => pair.id) })}
                >
                  {t("Remove pack")}
                </ActionButton>
              </>
            ) : (
              <SectionCard>
                <SectionRow>
                  <div>
                    <div className={styles.packTitle}>
                      <p className={styles.title}>{t("Everyday essentials")}</p>
                      {available.length > 0 && (
                        <button
                          type='button'
                          className={styles.all}
                          onClick={() =>
                            toggle(
                              available.map((entry) => entry.id),
                              chosen.length < available.length,
                            )
                          }
                        >
                          {chosen.length === available.length ? t("Deselect all") : t("Select all")}
                        </button>
                      )}
                    </div>
                    <SectionNote>
                      {table && isCurrent && available.length === 0
                        ? t("All these pairs are in your words. Play them on Learn.")
                        : t("Select pairs to try without saving or add to your words. Existing pairs are skipped.")}
                    </SectionNote>
                  </div>
                </SectionRow>
                {STARTER_TOPICS.map((topic) => (
                  <TopicRows
                    key={topic}
                    title={t(TOPIC_TITLES[topic])}
                    items={entries.filter((entry) => entry.topic === topic)}
                    taken={taken}
                    selected={selected ?? new Set()}
                    isOpen={expanded.has(topic)}
                    addedOne={added(true)}
                    addedAll={added(false)}
                    onToggle={toggle}
                    onOpenChange={() =>
                      setExpanded((before) => {
                        const next = new Set(before);
                        if (!next.delete(topic)) next.add(topic);
                        return next;
                      })
                    }
                  />
                ))}
              </SectionCard>
            )}
          </>
        )}
      </Sheet>
      {/* Beside the sheet, not in it: the sheet moves by `transform`, which a fixed dialog inside would be tied to. */}
      {typeof document !== "undefined" &&
        createPortal(
          <LazyMotion features={loadFeatures}>
            <ConfirmDialog
              isOpen={removal !== null && isOpen}
              title={t("Delete {count} word pairs?", { count: removal?.ids.length ?? 0 })}
              confirmText={t("Delete")}
              busy={busy}
              onConfirm={() => void remove()}
              onCancel={() => setRemoval(null)}
            >
              <p>{`${removal?.title ?? ""} · ${directionTagName(pack)}`}</p>
              <p>{t("Only unchanged pairs you added from Starter packs are removed. Pairs you edited and your own words stay.")}</p>
            </ConfirmDialog>
          </LazyMotion>,
          document.body,
        )}
    </>
  );
}

interface TopicRowsProps {
  title: string;
  items: Entry[];
  taken: Set<string>;
  selected: Set<string>;
  isOpen: boolean;
  addedOne: string;
  addedAll: string;
  onToggle: (ids: string[], on: boolean) => void;
  onOpenChange: () => void;
}

/** A topic: a round tick for all of its pairs, its name, how many are ticked of how many there are, and its pairs under
 * it when it's open, each with a square tick. A pair that's in the library is greyed, says "Added", and isn't counted. */
function TopicRows({ title, items, taken, selected, isOpen, addedOne, addedAll, onToggle, onOpenChange }: TopicRowsProps) {
  const { t } = useI18n();
  const free = items.filter((item) => !taken.has(item.id)).map((item) => item.id);
  const count = free.filter((id) => selected.has(id)).length;
  const state = free.length === 0 || count === 0 ? "false" : count === free.length ? "true" : "mixed";
  return (
    <div className={styles.topic} data-open={isOpen || undefined}>
      <div className={styles.topicRow}>
        <button
          type='button'
          role='checkbox'
          className={styles.round}
          aria-checked={state}
          aria-label={`${title}: ${free.length === 0 ? addedAll : t("{ticked} of {total}", { ticked: count, total: items.length })}`}
          disabled={free.length === 0}
          onClick={() => onToggle(free, count < free.length)}
        >
          {state === "true" ? <Check size={16} strokeWidth={3} /> : state === "mixed" ? <Minus size={16} strokeWidth={3} /> : null}
        </button>
        <button type='button' className={styles.expand} aria-expanded={isOpen} onClick={onOpenChange}>
          <span className={styles.title}>{title}</span>
          {free.length === 0 ? <span className={styles.pill}>{addedAll}</span> : <span className={styles.count}>{`${count}/${items.length}`}</span>}
          <ChevronDown size={18} aria-hidden='true' data-open={isOpen || undefined} />
        </button>
      </div>
      {isOpen && (
        <ul className={styles.entries}>
          {items.map((item) => {
            const isAdded = taken.has(item.id);
            return (
              <li key={item.id}>
                <label className={styles.entry} data-added={isAdded || undefined}>
                  <input
                    type='checkbox'
                    checked={!isAdded && selected.has(item.id)}
                    disabled={isAdded}
                    onChange={(e) => onToggle([item.id], e.target.checked)}
                  />
                  <span className={styles.square} aria-hidden='true'>
                    <Check size={14} strokeWidth={3} />
                  </span>
                  <span className={styles.pairLine}>
                    <span>{item.first}</span>
                    <span>{item.second}</span>
                  </span>
                  {isAdded && <span className={styles.pill}>{addedOne}</span>}
                </label>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** The ticked pairs on a board, untimed and with the player's own settings. Nothing is saved, and no result is kept. */
function Practice({ entries }: { entries: Entry[] }) {
  const { t } = useI18n();
  const { showSparkles, endlessMode, fasterRefills, mixColumns, showMistakes, fastAnimations } = useGameOptions();
  const [matches, setMatches] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  // The same pairs for the whole try: new ones would deal the board again.
  const [pairs] = useState<Pair[]>(() =>
    entries.map((entry) => ({ id: entry.id, user_id: "starter", word1: entry.first, word2: entry.second, tag_ids: [] })),
  );
  const most = pairs.length - (endlessMode ? 1 : 0);
  const rows = Math.max(rowCountOptions[0], Math.min(readPersisted("pl-row-count", 5), most));
  const solved = useCallback(() => setMatches((n) => n + 1), []);
  const missed = useCallback(() => setMistakes((n) => n + 1), []);

  return (
    <div className={styles.practice}>
      <div className={styles.counters} aria-live='polite'>
        <p>{t("{count} matches", { count: matches })}</p>
        {showMistakes && <p className={styles.error}>{t("{count} mistakes", { count: mistakes })}</p>}
      </div>
      <div className={styles.board} style={{ "--rows": rows } as React.CSSProperties}>
        <PairList
          numPairs={rows}
          isGameRunning
          pairs={pairs}
          onPairSolved={solved}
          onPairMistake={missed}
          endlessMode={endlessMode}
          fasterRefills={endlessMode && fasterRefills}
          showSparkles={showSparkles}
          mixColumns={mixColumns}
          fastAnimations={fastAnimations}
        />
      </div>
    </div>
  );
}

export default StarterPacks;
