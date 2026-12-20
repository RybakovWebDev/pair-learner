import { readFileSync } from "node:fs";
import path from "node:path";

import { entriesOf, parseTable, STARTER_LANGUAGES, type Topic } from "@/data/starter";
import type { Lang } from "@/i18n/languages";

/** The starter pack's words for a page that people find in a search, read when the site is built: the page's language is
 * the one the visitor knows, and it starts with German on an English page and English on every other. With a topic, only
 * its first ten. The languages have their names in the page's language (made here: a browser may spell one otherwise). */
export function starterWords(lang: Lang, topic?: Topic) {
  const table = parseTable(readFileSync(path.join(process.cwd(), "public/starter/Everyday.tsv"), "utf8"));
  const startsWith = lang === "en" ? "de" : "en";
  const entries = entriesOf(table, { known: lang, learning: startsWith });
  const names = new Intl.DisplayNames([lang], { type: "language" });
  return {
    known: lang as string,
    startsWith,
    entries: topic ? entries.filter((entry) => entry.topic === topic).slice(0, 10) : entries,
    languages: STARTER_LANGUAGES.map((code) => {
      const name = names.of(code) ?? code;
      return { code: code as string, name: name.charAt(0).toLocaleUpperCase(lang) + name.slice(1) };
    }),
  };
}

export type StarterWords = ReturnType<typeof starterWords>;
