"use client";
import { useMemo } from "react";

import styles from "./AnswerExample.module.css";

import LanguagePicker from "../LanguagePicker";
import WordBoard from "../WordBoard";

import { useStarterWords } from "@/hooks/useStarterWords";
import { useI18n } from "@/i18n/I18n";
import type { StarterWords } from "@/site/starterWords";
import { importedPairs } from "@/utils/wordList";

/** What the prompt leads to: a list as an assistant writes it (as the prompt asks: the word to learn first, then a comma),
 * and the same list as a game. The words are the starter pack's, not an assistant's. */
function AnswerExample({ words }: { words: StarterWords }) {
  const { t } = useI18n();
  const { entries, wanted, choose, failed } = useStarterWords(words);
  const list = useMemo(() => entries.map((entry) => ({ first: entry.second, second: entry.first })), [entries]);
  const pairs = useMemo(() => importedPairs(list), [list]);
  return (
    <>
      <div className={styles.card}>
        <LanguagePicker label={t("I’m learning")} value={wanted} onChange={choose} languages={words.languages} known={words.known} />
        <pre className={styles.list} data-testid='answer-example'>
          {list.map((pair) => `${pair.first}, ${pair.second}`).join("\n")}
        </pre>
        <div aria-live='polite'>
          {failed && <p className={styles.error}>{t("The words could not be loaded. Check your connection and try again.")}</p>}
        </div>
      </div>
      <p>{t("Pasted into Pair Learner, the same list becomes a game. Try it:")}</p>
      <WordBoard pairs={pairs} />
    </>
  );
}

export default AnswerExample;
