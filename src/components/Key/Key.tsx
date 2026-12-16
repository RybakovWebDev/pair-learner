import { ReactNode } from "react";

import styles from "./Key.module.css";

/** A key of the keyboard, as it's shown in a hint. */
const Key = ({ children }: { children: ReactNode }) => <kbd className={styles.key}>{children}</kbd>;

export default Key;
