import { ChevronDown, Edit, Trash2 } from "react-feather";

import pairStyles from "../EditWordsPair/EditWordsPair.module.css";
import controlStyles from "../EditWordsPairControls/EditWordsPairControls.module.css";
import styles from "./EditWordsPairSkeleton.module.css";

interface EditWordsPairSkeletonProps {
  rows?: number;
}

/**
 * Placeholder rows shown while the Word Editor loads. Built from the real pair block's CSS classes (and real, disabled
 * inputs), so each row has exactly the size of a word pair and the list can replace it without moving anything.
 */
function EditWordsPairSkeleton({ rows = 5 }: EditWordsPairSkeletonProps) {
  return (
    <div role='status' aria-label='Loading word pairs' className={styles.skeleton}>
      <ul className={styles.list} aria-hidden='true'>
        {Array.from({ length: rows }, (_, row) => (
          <li key={row} className={pairStyles.wordPairListItem}>
            {/* 0.7 like a real row that isn't being edited, so the labels don't look brighter than the rows to come. */}
            <div className={pairStyles.wordDetailsWrapper} style={{ opacity: 0.7 }}>
              {[
                ["Word 1:", pairStyles.wordWrapper1],
                ["Word 2:", pairStyles.wordWrapper2],
              ].map(([label, wrapper]) => (
                <div key={label} className={pairStyles.wordWrapperOuter}>
                  <span className={pairStyles.wordAttribute}>{label}</span>
                  <div className={`${wrapper} ${styles.shimmer}`}>
                    <input disabled tabIndex={-1} />
                  </div>
                </div>
              ))}
              <div className={pairStyles.pairTagsWrapper}>
                <div className={pairStyles.pairTagsLabelWrapper}>
                  <p>Tags:</p>
                  <ChevronDown />
                </div>
              </div>
            </div>
            {/* The real Edit and Delete buttons, dimmed and disabled like the buttons above the list while it loads. */}
            <div className={pairStyles.controlsWrapper}>
              <div className={controlStyles.controlButton} style={{ opacity: 0.5 }}>
                <button disabled tabIndex={-1}>
                  <Edit />
                </button>
              </div>
              <div className={controlStyles.controlButton} style={{ opacity: 0.5 }}>
                <button disabled tabIndex={-1}>
                  <Trash2 />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default EditWordsPairSkeleton;
