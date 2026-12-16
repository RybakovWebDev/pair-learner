import styles from "../account/page.module.css";

import Settings from "@/components/Settings";

export const metadata = { title: "Settings · Pair Learner" };

export default function SettingsPage() {
  return (
    <main className={styles.main}>
      <Settings />
    </main>
  );
}
