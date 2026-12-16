import styles from "./page.module.css";

import EditWords from "@/components/EditWords";

export default function EditPage() {
  return (
    <main className={styles.main}>
      <EditWords />
    </main>
  );
}
