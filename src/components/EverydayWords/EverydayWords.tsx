"use client";
import { useMemo, useRef, useState } from "react";
import { ChevronDown } from "react-feather";

import styles from "./EverydayWords.module.css";

import PairList from "../PairList";
import Toggle from "../Toggle";

import type { Pair } from "@/constants";
import { entriesOf, loadTable, STARTER_TOPICS, TOPIC_TITLES, type Entry, type Table } from "@/data/starter";
import { useHydrated } from "@/hooks/useHydrated";
import { readPersisted } from "@/hooks/usePersistentState";
import { useI18n } from "@/i18n/I18n";
import { Link } from "@/i18n/navigation";
import { rich } from "@/i18n/rich";

interface EverydayWordsProps {
  /** The language of the page: the words on the left. */
  known: string;
  /** The language to learn that the page is built with. */
  startsWith: string;
  /** The 200 pairs of that direction, so they're in the page as it comes. */
  entries: Entry[];
  /** The twelve languages by their names in the page's language (made on the server: a browser may spell one otherwise). */
  languages: { code: string; name: string }[];
}

/** The Everyday words page below its introduction: the language to learn, a board with those words, the way to
 * keep them, and all of them by topic. Another language's words come from the starter packs' table, fetched when asked for. */
function EverydayWords({ known, startsWith, entries: firstEntries, languages }: EverydayWordsProps) {
  const { t } = useI18n();
  const [table, setTable] = useState<Table | null>(null);
  const [learning, setLearning] = useState(startsWith);
  // What the menu shows: the choice, also while its words are on their way.
  const [wanted, setWanted] = useState(startsWith);
  const latest = useRef(startsWith);
  const [failed, setFailed] = useState(false);
  const [isEndless, setIsEndless] = useState(false);
  const hydrated = useHydrated();
  const fast = hydrated && readPersisted("pl-fast-animations", false);

  const entries = useMemo(
    () => (learning === startsWith || !table ? firstEntries : entriesOf(table, { known, learning })),
    [firstEntries, known, learning, startsWith, table],
  );
  // The same pairs as long as the language stays: new ones would deal a new board.
  const pairs = useMemo<Pair[]>(
    () => entries.map((entry) => ({ id: entry.id, user_id: "starter", word1: entry.first, word2: entry.second, tag_ids: [] })),
    [entries],
  );
  const choose = (code: string) => {
    latest.current = code;
    setWanted(code);
    setFailed(false);
    if (code === startsWith) return setLearning(code);
    loadTable()
      .then((loaded) => {
        if (latest.current !== code) return;
        setTable(loaded);
        setLearning(code);
      })
      .catch(() => {
        if (latest.current !== code) return;
        latest.current = learning;
        setWanted(learning);
        setFailed(true);
      });
  };

  const nameOf = (code: string) => languages.find((language) => language.code === code)?.name ?? code;

  return (
    <>
      <section className={styles.card} aria-label={t("Try it here")}>
        <label className={styles.picker}>
          <span>{t("I’m learning")}</span>
          <span className={styles.select}>
            <select value={wanted} onChange={(e) => choose(e.target.value)}>
              {languages
                .filter((language) => language.code !== known)
                .map((language) => (
                  <option key={language.code} value={language.code}>
                    {language.name}
                  </option>
                ))}
            </select>
            <ChevronDown size={18} aria-hidden='true' />
          </span>
        </label>
        <PairList pairs={pairs} isGameRunning endlessMode={isEndless} fastAnimations={fast} />
        <div className={styles.endless}>
          <Toggle
            labelText={t("Endless mode")}
            note={t("Solved pairs are replaced while you play")}
            checked={isEndless}
            onChange={() => setIsEndless(!isEndless)}
          />
        </div>
      </section>
      <div aria-live='polite'>
        {failed ? (
          <p className={styles.error}>{t("The words could not be loaded. Check your connection and try again.")}</p>
        ) : (
          <p className={styles.note}>{t("Learning another language? Choose it above: the same 200 words are here in twelve languages.")}</p>
        )}
      </div>

      <section>
        <h2>{t("Add these to my words")}</h2>
        <p>
          {rich(
            t(
              "To keep these words and play timed rounds, start without an account or sign in on the <link>home page</link>, then open Starter packs. There you can add all ten topics or only the ones you choose. They’re added to your custom word pairs, each with a tag for its topic.",
            ),
            { link: (text) => <Link href='/'>{text}</Link> },
          )}
        </p>
      </section>

      <section>
        <h2>{t("All 200 words by topic")}</h2>
        <p>{t("This is a first vocabulary for everyday situations. It isn’t the official word list of any course or exam.")}</p>
        {STARTER_TOPICS.map((topic) => (
          <table key={topic} className={styles.words}>
            <caption>{t(TOPIC_TITLES[topic])}</caption>
            <thead>
              <tr>
                <th scope='col'>{nameOf(known)}</th>
                <th scope='col'>{nameOf(learning)}</th>
              </tr>
            </thead>
            <tbody>
              {entries
                .filter((entry) => entry.topic === topic)
                .map((entry) => (
                  <tr key={entry.id}>
                    <td>{entry.first}</td>
                    <td lang={learning}>{entry.second}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        ))}
      </section>
    </>
  );
}

export default EverydayWords;
