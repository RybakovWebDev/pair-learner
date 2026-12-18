"use client";
import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { LogOut, Monitor } from "react-feather";

import styles from "./AccountSettings.module.css";

import ActionButton from "../ActionButton";
import ChoiceDialog from "../ChoiceDialog";
import { SectionRow } from "../Section";

import { useLibrary } from "@/contexts/LibraryContext";
import { useUserContext } from "@/contexts/UserContext";
import { clearLocalLibrary } from "@/data/localLibrary";
import { copyAccountToBrowser } from "@/data/transfer";
import { supabase } from "@/utils/supabase/client";
import { useI18n } from "@/i18n/I18n";

/** The sign-out button. It asks first, and offers to keep a copy of the words in this browser, to go on without an account
 * (the app's "Keep words on this iPhone"). Signing in again later asks whether to combine them. */
function SignOut() {
  const { t } = useI18n();
  const { user, setUser } = useUserContext();
  const { library, setLocal } = useLibrary();
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** How many pairs the account has, for the question. */
  const [account, setAccount] = useState<{ pairs: number; tags: number } | null>(null);

  const ask = () => {
    setIsAsking(true);
    setAccount(null);
    if (library)
      Promise.all([library.countPairs(), library.fetchTags()]).then(([pairs, tags]) =>
        setAccount({ pairs: pairs.count ?? 0, tags: tags.data?.length ?? 0 }),
      );
  };
  const pairs = (count: number) => t("{count} word pairs", { count });
  // Tags too, when the account has any.
  const summary = (pairCount: number, tagCount: number) =>
    account?.tags ? `${pairs(pairCount)}, ${t("{count} tags", { count: tagCount })}` : pairs(pairCount);

  const signOut = async (keepCopy: boolean) => {
    setIsSigningOut(true);
    setFailure(null);
    if (keepCopy && user) {
      const { error } = await copyAccountToBrowser(user.id);
      if (error) {
        console.error("Keeping a copy:", error);
        setFailure(t("Your words couldn't be copied to this browser. You're still signed in."));
        setIsSigningOut(false);
        setIsAsking(false);
        return;
      }
    }
    // Without a connection this fails and the session stays, so the page must not look signed out.
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.error("Error signing out:", error);
      if (keepCopy) await clearLocalLibrary();
      setFailure(t("You couldn't be signed out. Please check your connection and try again."));
      setIsSigningOut(false);
      setIsAsking(false);
      return;
    }
    if (keepCopy) setLocal(true);
    setUser(null);
    router.push(keepCopy ? "/learn" : "/");
  };

  return (
    <SectionRow>
      <ActionButton icon={<LogOut size={20} />} onClick={ask} busy={isSigningOut}>
        {t("Sign out")}
      </ActionButton>
      <div aria-live='polite' className={styles.message}>
        {failure && <p className={styles.errorMessage}>{failure}</p>}
      </div>
      <ChoiceDialog
        isOpen={isAsking}
        title={t("Sign out")}
        counts={[
          { label: t("In your account"), value: account === null ? "…" : summary(account.pairs, account.tags) },
          { label: t("In this browser"), value: summary(0, 0) },
        ]}
        choices={[
          {
            key: "keep",
            icon: <Monitor size={20} />,
            title: t("Keep words in this browser"),
            detail: t("You can go on using them here without an account. Changes made here reach your account only if you combine them when you sign in again."),
          },
          {
            key: "leave",
            icon: <LogOut size={20} />,
            title: t("Leave nothing in this browser"),
            detail: t("Your words stay in your account in the cloud, and come back when you sign in again."),
          },
        ]}
        cancel={{ title: t("Cancel") }}
        busy={isSigningOut}
        onChoose={(key) => void signOut(key === "keep")}
        onCancel={() => setIsAsking(false)}
      />
    </SectionRow>
  );
}

export default SignOut;
