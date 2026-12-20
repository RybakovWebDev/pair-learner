import { readFileSync } from "node:fs";
import path from "node:path";

import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import dynamic from "next/dynamic";

import article from "./privacy.module.css";

import EverydayWords from "@/components/EverydayWords";

import { entriesOf, parseTable, STARTER_LANGUAGES } from "@/data/starter";
import { getI18n } from "@/i18n/server";
import { msg } from "@/i18n/translate";

const Footer = dynamic(() => import("@/components/Footer"));

// The title, the description and the heading name the language the page starts with: German on the English page, and
// English on every other (so each translation of these three says "English").
export const everydayWordsMetadata = (lang: Lang) =>
  pageMetadata(lang, "/everyday-words", {
    title: msg("200 everyday German words in a matching game · Pair Learner"),
    description:
      msg("200 everyday German words in ten topics: play them in a free word matching game and read the full list. No account needed."),
  });

/** The starter pack's table, the app's own file, read when the site is built. */
const table = () => parseTable(readFileSync(path.join(process.cwd(), "public/starter/Everyday.tsv"), "utf8"));

/** For people who search for a list of basic words in a language: the starter pack's 200 words on a board to play, and as a
 * table to read (in the page as built, for the language it starts with). It also says what the site is. */
export default function EverydayWordsPage({ lang }: { lang: Lang }) {
  const { t } = getI18n(lang);
  // The page's language is the one the visitor knows.
  const learning = lang === "en" ? "de" : "en";
  const names = new Intl.DisplayNames([lang], { type: "language" });
  const nameOf = (code: string) => {
    const name = names.of(code) ?? code;
    return name.charAt(0).toLocaleUpperCase(lang) + name.slice(1);
  };
  return (
    <main className={article.main}>
      <article className={article.article}>
        <h1>{t("Everyday German: 200 words in a game and a list")}</h1>
        <p>
          {t("Pair Learner is a free game for learning words: you see two columns and match each word with its translation. Here you can play it with 200 everyday words and phrases, in ten topics from food to time.")}
        </p>
        <p>
          {t("Play on the board below, or read the whole list under it. Normally you play with your own custom word pairs; these 200 are a set to start with. There are no ads, and you don’t need an account.")}
        </p>
        <EverydayWords
          known={lang}
          startsWith={learning}
          entries={entriesOf(table(), { known: lang, learning })}
          languages={STARTER_LANGUAGES.map((code) => ({ code, name: nameOf(code) }))}
        />
      </article>
      <Footer />
    </main>
  );
}
