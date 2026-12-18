"use client";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { Check, LogOut, X } from "react-feather";

import styles from "./AccountSettings.module.css";

import ActionButton from "../ActionButton";
import { SectionRow } from "../Section";

import { useUserContext } from "@/contexts/UserContext";
import { supabase } from "@/utils/supabase/client";
import { useI18n } from "@/i18n/I18n";

/** The sign-out button, which asks once more in its place. */
function SignOut() {
  const { t } = useI18n();
  const { setUser } = useUserContext();
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const signOut = async () => {
    setIsSigningOut(true);
    setHasFailed(false);
    // Without a connection this fails and the session stays, so the page must not look signed out.
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Error signing out:", error);
      setHasFailed(true);
      setIsSigningOut(false);
      setIsConfirming(false);
      return;
    }
    setUser(null);
    router.push("/");
  };

  return (
    <SectionRow>
      {isConfirming ? (
        <>
          <p className={styles.rowTitle}>{t("Sign out of Pair Learner?")}</p>
          <div className={styles.saveAndCancel}>
            <ActionButton icon={<Check size={20} />} onClick={signOut} busy={isSigningOut} autoFocus>
              {t("Yes, sign out")}
            </ActionButton>
            <ActionButton icon={<X size={20} />} onClick={() => setIsConfirming(false)} disabled={isSigningOut}>
              {t("Cancel")}
            </ActionButton>
          </div>
        </>
      ) : (
        <ActionButton icon={<LogOut size={20} />} onClick={() => setIsConfirming(true)}>
          {t("Sign out")}
        </ActionButton>
      )}
      <div aria-live='polite' className={styles.message}>
        {hasFailed && (
          <p className={styles.errorMessage}>
            {t("You couldn't be signed out. Please check your connection and try again.")}
          </p>
        )}
      </div>
    </SectionRow>
  );
}

export default SignOut;
