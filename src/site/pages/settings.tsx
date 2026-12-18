import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import styles from "./account.module.css";

import { msg } from "@/i18n/translate";
import Settings from "@/components/Settings";

export const settingsMetadata = (lang: Lang) => pageMetadata(lang, "/settings", { title: msg("Settings · Pair Learner"), index: false });

export default function SettingsPage({ lang }: { lang: Lang }) {
  return (
    <main className={styles.main}>
      <Settings />
    </main>
  );
}
