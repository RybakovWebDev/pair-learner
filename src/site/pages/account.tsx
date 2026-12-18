import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import styles from "./account.module.css";

import { msg } from "@/i18n/translate";
import AccountSettings from "@/components/AccountSettings";

// Only for people who are signed in, so there is nothing here to find in a search.
// Only for people who are signed in, so there is nothing here to find in a search.
export const accountMetadata = (lang: Lang) => pageMetadata(lang, "/account", { title: msg("Account · Pair Learner"), index: false });

export default function Home({ lang }: { lang: Lang }) {
  return (
    <main className={styles.main}>
      <AccountSettings />
    </main>
  );
}
