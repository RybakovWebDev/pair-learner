import styles from "./page.module.css";

import Game from "@/components/Game";

// Only for people who are signed in, so there is nothing here to find in a search.
export const metadata = { title: "Learn · Pair Learner", robots: { index: false } };

export default function LearnPage() {
  return (
    <main className={styles.main}>
      <Game />
    </main>
  );
}
