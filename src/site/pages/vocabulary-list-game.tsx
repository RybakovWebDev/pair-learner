import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import dynamic from "next/dynamic";
import { Link } from "@/i18n/navigation";

import article from "./privacy.module.css";

import ListGame from "@/components/ListGame";

import { getI18n } from "@/i18n/server";
import { rich } from "@/i18n/rich";
import { msg } from "@/i18n/translate";
import { starterWords } from "@/site/starterWords";
import { MAX_PAIRS, MAX_WORD_LENGTH } from "@/utils/fileUtils";

const Footer = dynamic(() => import("@/components/Footer"));

export const vocabularyListGameMetadata = (lang: Lang) =>
  pageMetadata(lang, "/vocabulary-list-game", {
    title: msg("Turn your vocabulary list into a matching game · Pair Learner"),
    description:
      msg("Paste your word list or open a CSV or Excel file, and play it as a matching game right away. Free, with no account needed."),
  });

/** For people who have a list of words and search for a way to play it: they can do it here, without starting anything. */
export default function VocabularyListGame({ lang }: { lang: Lang }) {
  const { t } = getI18n(lang);
  return (
    <main className={article.main}>
      <article className={article.article}>
        <h1>{t("Play your own vocabulary list as a game")}</h1>
        <p>
          {t("Pair Learner is a free game for learning words: you see two columns and match each word with its translation. Paste your own list here and play it right away. There are no ads, and you don’t need an account.")}
        </p>

        <ListGame words={starterWords(lang, "food")} />

        <section>
          <h2>{t("What your list should look like")}</h2>
          <ul>
            <li>{t("Two columns: the word and its translation. You can also copy two columns from Excel or Google Sheets and paste them.")}</li>
            <li>{t("Up to {max} pairs at once. A CSV or Excel file can be up to 2 MB.", { max: MAX_PAIRS })}</li>
            <li>{t("Short words and phrases: they are cut at the first comma or after {length} characters.", { length: MAX_WORD_LENGTH })}</li>
          </ul>
        </section>

        <section>
          <h2>{t("No list yet?")}</h2>
          <p>
            {rich(t("An AI assistant can write one for you: <ai>here is a prompt to copy</ai>. Or start with <words>200 everyday words</words>."), {
              ai: (text) => <Link href='/ai-vocabulary-list'>{text}</Link>,
              words: (text) => <Link href='/everyday-words'>{text}</Link>,
            })}
          </p>
        </section>

        <section>
          <h2>{t("Keep your list")}</h2>
          <p>
            {rich(
              t("To save your words, sort them with custom tags and play timed rounds, start without an account or sign in on the <link>home page</link>. Then open “Import a list” and add the same list there."),
              { link: (text) => <Link href='/'>{text}</Link> },
            )}
          </p>
        </section>
      </article>
      <Footer />
    </main>
  );
}
