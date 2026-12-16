"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, LogOut, X } from "react-feather";

import styles from "./AccountSettings.module.css";

import ActionButton from "../ActionButton";
import { SectionRow } from "../Section";

import { useUserContext } from "@/contexts/UserContext";
import { supabase } from "@/utils/supabase/client";

/** The sign-out button, which asks once more in its place. */
function SignOut() {
  const { setUser } = useUserContext();
  const router = useRouter();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const signOut = async () => {
    setIsSigningOut(true);
    try {
      await supabase.auth.signOut();
      setUser(null);
      router.push("/");
    } catch (error) {
      console.error("Error logging out:", error);
      setIsSigningOut(false);
      setIsConfirming(false);
    }
  };

  return (
    <SectionRow>
      {isConfirming ? (
        <>
          <p className={styles.rowTitle}>Sign out of Pair Learner?</p>
          <div className={styles.saveAndCancel}>
            <ActionButton icon={<Check size={20} />} onClick={signOut} busy={isSigningOut} autoFocus>
              Yes, sign out
            </ActionButton>
            <ActionButton icon={<X size={20} />} onClick={() => setIsConfirming(false)} disabled={isSigningOut}>
              Cancel
            </ActionButton>
          </div>
        </>
      ) : (
        <ActionButton icon={<LogOut size={20} />} onClick={() => setIsConfirming(true)}>
          Sign out
        </ActionButton>
      )}
    </SectionRow>
  );
}

export default SignOut;
