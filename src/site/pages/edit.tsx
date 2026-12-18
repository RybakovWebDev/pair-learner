import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import styles from "./edit.module.css";

import { msg } from "@/i18n/translate";
import EditWords from "@/components/EditWords";

// Only for people who are signed in, so there is nothing here to find in a search.
// Only for people who are signed in, so there is nothing here to find in a search.
export const editMetadata = (lang: Lang) => pageMetadata(lang, "/edit", { title: msg("Words · Pair Learner"), index: false });

export default function EditPage({ lang }: { lang: Lang }) {
  return (
    <main className={styles.main}>
      <EditWords />
    </main>
  );
}
