import { ReactNode } from "react";

import styles from "./Section.module.css";

/** A group of a page like Account or Settings: a small heading and what belongs to it. */
export function Section({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}

/** A filled card; lines separate its rows (`SectionRow`). */
export const SectionCard = ({ children }: { children: ReactNode }) => <div className={styles.card}>{children}</div>;

export const SectionRow = ({ children }: { children: ReactNode }) => <div className={styles.row}>{children}</div>;

/** Small text under a control, saying what it does. */
export const SectionNote = ({ children }: { children: ReactNode }) => <p className={styles.note}>{children}</p>;
