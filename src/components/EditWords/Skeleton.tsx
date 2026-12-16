import { Layers, Tag, Trash2 } from "react-feather";

import styles from "./EditWords.module.css";
import control from "./DeleteControl.module.css";

import Shimmer from "../Shimmer";

/** Placeholder cards while the Word Editor loads. They're built from the real cards' styles, so the real ones can replace
 * them without moving anything. */
function Skeleton({ kind }: { kind: "pairs" | "tags" }) {
  return (
    <div role='status' aria-label={kind === "pairs" ? "Loading word pairs" : "Loading tags"} className={styles.skeleton}>
      <ul className={styles.list} aria-hidden='true'>
        {Array.from({ length: 6 }, (_, row) => (
          <li key={row} className={styles.card}>
            <div className={styles.fields}>
              {Array.from({ length: kind === "pairs" ? 2 : 1 }, (_, i) => (
                <div key={i} className={styles.field}>
                  <Shimmer />
                </div>
              ))}
            </div>
            {kind === "pairs" && (
              <div className={styles.tagsRow}>
                <div className={styles.tags}>
                  <Tag size={18} />
                </div>
              </div>
            )}
            {kind === "tags" && (
              <div className={styles.uses}>
                <Layers size={16} />
              </div>
            )}
            <div className={styles.footer}>
              <div className={control.control} style={{ opacity: 0.5 }}>
                <button type='button' disabled tabIndex={-1}>
                  <Trash2 size={17} />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Skeleton;
