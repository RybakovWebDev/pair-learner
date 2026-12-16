import { RefreshCw } from "react-feather";

import styles from "./EditWords.module.css";

import ActionButton from "../ActionButton";

const LoadFailed = ({ onRetry }: { onRetry: () => void }) => (
  <div className={styles.loadFailed} role='alert'>
    <p className={styles.error}>Failed to load your data. Please check your connection and try again.</p>
    <ActionButton icon={<RefreshCw size={20} />} onClick={onRetry}>
      Retry
    </ActionButton>
  </div>
);

export default LoadFailed;
