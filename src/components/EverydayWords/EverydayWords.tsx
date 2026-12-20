"use client";
import { useMemo } from "react";

import styles from "./EverydayWords.module.css";

import LanguagePicker from "../LanguagePicker";
import WordBoard from "../WordBoard";

import type { Pair } from "@/constants";
import { STARTER_TOPICS, TOPIC_TITLES } from "@/data/starter";
import { useStarterWords } from "@/hooks/useStarterWords";
import { useI18n } from "@/i18n/I18n";
import { Link } from "@/i18n/navigation";
import { rich } from "@/i18n/rich";
import type { StarterWords } from "@/site/starterWords";

/** The Everyday words page below its introduction: the language to learn, a board with those words, the way to
 * keep them, and all of them by topic. */
function EverydayWords({ words }: { words: StarterWords }) {
  const { t } = useI18n();
  const { known, languages } = words;
  const { entries, learning, wanted, choose, failed } = useStarterWords(words);
  const pairs = useMemo<Pair[]>(
    () => entries.map((entry) => ({ id: entry.id, user_id: "starter", word1: entry.first, word2: entry.second, tag_ids: [] })),
    [entries],
  );

  const nameOf = (code: string) => languages.find((language) => language.code === code)?.name ?? code;

  return (
    <>
      <WordBoard pairs={pairs}>
        <LanguagePicker label={t("I’m learning")} value={wanted} onChange={choose} languages={languages} known={known} />
      </WordBoard>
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
