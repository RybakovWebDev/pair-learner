"use client";
import { ReactNode, useState } from "react";
import { LazyMotion } from "framer-motion";
import { Monitor } from "react-feather";

import authStyles from "../Auth/Auth.module.css";
import styles from "./StartLocal.module.css";

import ConfirmDialog from "../ConfirmDialog";
import { useLibrary } from "@/contexts/LibraryContext";
import { localCounts } from "@/data/localLibrary";
import { useI18n } from "@/i18n/I18n";
import { useRouter } from "@/i18n/navigation";
import { useTour } from "../Tour";

const loadFeatures = () => import("../../features").then((res) => res.default);

/** "Start without an account": first says where the words will be kept (the roadmap's "Saved in this browser only"),
 * then opens Learn on this browser's library. Looks like the sign-in button beside it (`look` as Auth's). */
function StartLocal({ look = "wide", text, icon }: { look?: "wide" | "plain"; text?: string; icon?: ReactNode }) {
  const { t } = useI18n();
  const { startLocal } = useLibrary();
  const router = useRouter();
  const tour = useTour();
  const [isAsking, setIsAsking] = useState(false);
  const [cantStore, setCantStore] = useState(false);

  const start = async () => {
    // A browser that can't keep data for the site (some private windows) is told so before anything is typed.
    if ((await localCounts()) === null) {
      setIsAsking(false);
      setCantStore(true);
      return;
    }
    startLocal();
    setIsAsking(false);
    // The first time, the tour: from the demo here, through the pages, then Learn.
    if (!tour.startIfNew({ withDemo: true, returnTo: "/learn" })) router.push("/learn");
  };

  return (
    <LazyMotion features={loadFeatures}>
      <button
        type='button'
        className={look === "plain" ? undefined : authStyles.openButton}
        data-look={look}
        data-start-local
        onClick={() => {
          setCantStore(false);
          setIsAsking(true);
        }}
      >
        {icon ?? <Monitor size={look === "plain" ? 24 : 20} />}
        {text ?? t("Start without an account")}
      </button>
      {cantStore && (
        <p className={styles.error} role='alert'>
          {t("This browser can't keep words for the site. Private browsing or a setting may block it. You can still sign in.")}
        </p>
      )}
      <ConfirmDialog
        isOpen={isAsking}
        title={t("Saved in this browser only")}
        confirmText={t("Start")}
        isDanger={false}
        isWide
        onConfirm={start}
        onCancel={() => setIsAsking(false)}
      >
        <p>{t("You can use all learning and editing features without an account.")}</p>
        <p>
          {t(
            "Your words and tags won't sync or appear in another browser, browser profile or device. Clearing site data, losing browser storage or closing a private session can erase them. Safari can also delete them after 7 days without a visit, unless you add this site to your Home Screen or Dock.",
          )}
        </p>
        <p>{t("Export a backup to keep a copy or move it manually. Sign in if you want automatic sync.")}</p>
      </ConfirmDialog>
    </LazyMotion>
  );
}

export default StartLocal;
