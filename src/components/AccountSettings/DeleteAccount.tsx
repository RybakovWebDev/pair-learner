"use client";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import type { User } from "@supabase/supabase-js";
import { UserX } from "react-feather";

import styles from "./AccountSettings.module.css";

import ActionButton from "../ActionButton";
import ConfirmDialog from "../ConfirmDialog";
import { SectionNote, SectionRow } from "../Section";
import { announceAccountDeleted } from "../Welcome/AccountDeletedNotice";

import { useUserContext } from "@/contexts/UserContext";
import { deleteOwnAccount } from "@/data/account";
import { supabase } from "@/utils/supabase/client";
import { useI18n } from "@/i18n/I18n";

/** The t("Delete my account") row. */
function DeleteAccount({ user }: { user: User }) {
  const { t } = useI18n();
  const { setUser } = useUserContext();
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The app disconnects Apple itself. The website explains how to do it by hand.
  const usesApple = user.identities?.some((identity) => identity.provider === "apple");

  const confirm = async () => {
    setIsDeleting(true);
    const { error: deletionError } = await deleteOwnAccount();
    if (deletionError) {
      console.error("Error deleting the account:", deletionError);
      setError(t("Your account couldn't be deleted. Please try again."));
      setIsDeleting(false);
      setIsAsking(false);
      return;
    }
    // Only this browser's copy of the session is left; the account it belongs to is gone.
    announceAccountDeleted();
    await supabase.auth.signOut({ scope: "local" });
    setUser(null);
    router.push("/");
  };

  return (
    <SectionRow>
      <ActionButton
        danger
        icon={<UserX size={20} />}
        onClick={() => {
          setError(null);
          setIsAsking(true);
        }}
      >
        {t("Delete my account")}
      </ActionButton>
      <div aria-live='polite' aria-atomic='true' className={styles.message}>
        {error && <p className={styles.errorMessage}>{error}</p>}
      </div>
      <SectionNote>{t("Deletes your account with all its word pairs and tags for good.")}</SectionNote>

      <ConfirmDialog
        isOpen={isAsking}
        title={t("Delete your account?")}
        confirmText={t("Delete account")}
        busy={isDeleting}
        onConfirm={confirm}
        onCancel={() => setIsAsking(false)}
      >
        <p>{t("Your account, word pairs and tags will be permanently deleted. This cannot be undone.")}</p>
        {usesApple && (
          <p>
            {t("Pair Learner will still be listed under Sign in with Apple. To remove it there, open Settings on your iPhone or iPad, tap your name, then Sign in with Apple. Select Pair Learner, tap Delete and confirm.")}
          </p>
        )}
      </ConfirmDialog>
    </SectionRow>
  );
}

export default DeleteAccount;
