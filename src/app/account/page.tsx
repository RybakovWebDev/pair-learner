import styles from "./page.module.css";

import AccountSettings from "@/components/AccountSettings";

// Only for people who are signed in, so there is nothing here to find in a search.
export const metadata = { title: "Account · Pair Learner", robots: { index: false } };

export default function Home() {
  return (
    <main className={styles.main}>
      <AccountSettings />
    </main>
  );
}
