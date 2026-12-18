import { RefreshCw } from "react-feather";

import styles from "./EditWords.module.css";

import { useI18n } from "@/i18n/I18n";
import ActionButton from "../ActionButton";

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
  <div className={styles.loadFailed} role='alert'>
    <p className={styles.error}>{t("Failed to load your data. Please check your connection and try again.")}</p>
    <ActionButton icon={<RefreshCw size={20} />} onClick={onRetry}>
      {t("Retry")}
    </ActionButton>
  </div>
  );
}

export default LoadFailed;
