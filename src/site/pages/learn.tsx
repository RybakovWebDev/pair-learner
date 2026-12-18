import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import styles from "./learn.module.css";

import { msg } from "@/i18n/translate";
import Game from "@/components/Game";

// Only for people who are signed in, so there is nothing here to find in a search.
// Only for people who are signed in, so there is nothing here to find in a search.
export const learnMetadata = (lang: Lang) => pageMetadata(lang, "/learn", { title: msg("Learn · Pair Learner"), index: false });

export default function LearnPage({ lang }: { lang: Lang }) {
  return (
    <main className={styles.main}>
      <Game />
    </main>
  );
}
