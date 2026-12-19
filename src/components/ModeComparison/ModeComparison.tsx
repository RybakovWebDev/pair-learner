"use client";
import { ReactNode } from "react";
import { Check, X } from "react-feather";

import styles from "./ModeComparison.module.css";

import { useI18n } from "@/i18n/I18n";
import { msg } from "@/i18n/translate";

// The two ways of using the site, as the app compares them (`Shell/ModeComparison.swift`): "Local only" (this browser,
// no account) and "Cloud sync" (an account). The rows are the app's, said for a browser.
const FEATURES: { text: string; local: boolean; cloud: boolean }[] = [
  { text: msg("Play, add and edit words"), local: true, cloud: true },
  { text: msg("Tags and import"), local: true, cloud: true },
  { text: msg("Back up and restore your library"), local: true, cloud: true },
  { text: msg("No sign-up needed"), local: true, cloud: false },
  { text: msg("Saved to the cloud automatically"), local: false, cloud: true },
  { text: msg("Other browsers, devices and the apps"), local: false, cloud: true },
  { text: msg("Kept if this browser's data is cleared"), local: false, cloud: true },
];

/** The table: what the site does, and a tick or a cross under "Local" and "Cloud". */
export function ModeTable() {
  const { t } = useI18n();
  const mark = (has: boolean) =>
    has ? <Check size={18} strokeWidth={2.5} aria-hidden='true' /> : <X size={18} strokeWidth={2.5} aria-hidden='true' className={styles.no} />;
  return (
    <div className={styles.table}>
      <div className={styles.row} aria-hidden='true'>
        <span />
        <span className={styles.head}>{t("Local")}</span>
        <span className={styles.head}>{t("Cloud")}</span>
      </div>
      <ul>
        {FEATURES.map((feature) => (
          <li
            key={feature.text}
            className={styles.row}
            aria-label={t("{feature}. Local: {local}. Cloud: {cloud}.", {
              feature: t(feature.text),
              local: feature.local ? t("yes") : t("no"),
              cloud: feature.cloud ? t("yes") : t("no"),
            })}
          >
            <span aria-hidden='true'>{t(feature.text)}</span>
            <span className={styles.mark}>{mark(feature.local)}</span>
            <span className={styles.mark}>{mark(feature.cloud)}</span>
          </li>
        ))}
      </ul>
      <p className={styles.note}>{t("You can turn on cloud sync at any time by signing in, and take your words with you.")}</p>
    </div>
  );
}

/** A card for each way, with its button, then the table. */
function ModeComparison({ localAction, cloudAction }: { localAction: ReactNode; cloudAction: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className={styles.comparison}>
      <div className={styles.modes}>
        <div className={styles.mode}>
          <h3>{t("Local only")}</h3>
          <p>{t("No account needed. Your words stay in this browser on this device, and are lost if its data is cleared. Safari can also delete them after 7 days without a visit.")}</p>
          {localAction}
        </div>
        <div className={styles.mode}>
          <h3>{t("Cloud sync")}</h3>
          <p>{t("With a free account, your words are saved to the cloud, for this website and your other devices.")}</p>
          {cloudAction}
        </div>
      </div>
      <div className={styles.card}>
        <ModeTable />
      </div>
    </div>
  );
}

export default ModeComparison;
