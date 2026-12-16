import styles from "./page.module.css";

import AccountSettings from "@/components/AccountSettings";

export default function Home() {
  return (
    <main className={styles.main}>
      <AccountSettings />
    </main>
  );
}
