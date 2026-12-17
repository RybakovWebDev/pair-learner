import styles from "./page.module.css";

import EditWords from "@/components/EditWords";

// Only for people who are signed in, so there is nothing here to find in a search.
export const metadata = { title: "Words · Pair Learner", robots: { index: false } };

export default function EditPage() {
  return (
    <main className={styles.main}>
      <EditWords />
    </main>
  );
}
