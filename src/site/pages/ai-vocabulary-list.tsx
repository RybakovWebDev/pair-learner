import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import dynamic from "next/dynamic";
import { Link } from "@/i18n/navigation";

import article from "./privacy.module.css";
import styles from "./ai-vocabulary-list.module.css";

import AnswerExample from "@/components/AnswerExample";
import CopyPrompt from "@/components/CopyPrompt";

import { ASSISTANT_PROMPT } from "@/data/assistantPrompt";
import { getI18n } from "@/i18n/server";
import { rich } from "@/i18n/rich";
import { msg } from "@/i18n/translate";
import { starterWords } from "@/site/starterWords";
import { MAX_WORD_LENGTH } from "@/utils/fileUtils";

const Footer = dynamic(() => import("@/components/Footer"));

export const aiVocabularyListMetadata = (lang: Lang) =>
  pageMetadata(lang, "/ai-vocabulary-list", {
    title: msg("Make a vocabulary list with AI: prompt to copy · Pair Learner"),
    description:
      msg("A ready-made prompt that gets a vocabulary list on any topic and level from ChatGPT, Claude or Gemini. Copy it, then play the list as a matching game."),
  });

/** For people who search for a way to get a word list from an AI assistant: the prompt of Import a list, to read and copy. */
export default function AiVocabularyList({ lang }: { lang: Lang }) {
  const { t } = getI18n(lang);
  return (
    <main className={article.main}>
      <article className={article.article}>
        <h1>{t("Get a vocabulary list from an AI assistant")}</h1>
        <p>
          {t("An AI assistant such as ChatGPT, Claude or Gemini can write a vocabulary list for your topic and level. Copy this prompt and send it to your assistant. It asks you a few questions, then answers with the list.")}
        </p>
        <p>
          {rich(
            t("To learn the words, <link>paste the list into Pair Learner</link>. It’s a free game: you see two columns and match each word with its translation. There are no ads, and you don’t need an account."),
            { link: (text) => <Link href='/vocabulary-list-game'>{text}</Link> },
          )}
        </p>

        <div className={styles.card}>
          <blockquote className={styles.prompt}>{t(ASSISTANT_PROMPT)}</blockquote>
          <CopyPrompt />
        </div>

        <section className={styles.example}>
          <h2>{t("What you get")}</h2>
          <p>{t("Say you ask for ten travel words for beginners. The answer is a list like this one:")}</p>
          <AnswerExample words={starterWords(lang, "travel")} />
        </section>

        <section>
          <h2>{t("Check the list before you learn it")}</h2>
          <p>{t("AI assistants make mistakes, such as a wrong translation or a word nobody uses. Read the list first, and look up anything that seems odd in a dictionary.")}</p>
        </section>

        <section>
          <h2>{t("Why the prompt is so exact")}</h2>
          <ul>
            <li>{t("One pair per line with a comma between the two words: this is how the game reads a list.")}</li>
            <li>{t("A code block: most assistants put a copy button on it, so you get the list without the text around it.")}</li>
            <li>{t("At most {length} characters on each side: longer words are cut.", { length: MAX_WORD_LENGTH })}</li>
          </ul>
        </section>

        <section>
          <h2>{t("Is there AI in Pair Learner?")}</h2>
          <p>{t("No. Pair Learner has no AI in it and doesn’t send your words to any assistant.")}</p>
        </section>
      </article>
      <Footer />
    </main>
  );
}
