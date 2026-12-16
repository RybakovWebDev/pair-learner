"use client";
import { useState } from "react";
import { X } from "react-feather";

import styles from "./Welcome.module.css";

import { useHydrated } from "@/hooks/useHydrated";

const KEY = "pl-account-deleted";

/** Makes the home page say, once, that the account was deleted. */
export const announceAccountDeleted = () => {
  try {
    sessionStorage.setItem(KEY, "1");
  } catch {}
};

function wasAnnounced() {
  try {
    return sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

function AccountDeletedNotice() {
  const hydrated = useHydrated();
  const [closed, setClosed] = useState(false);

  if (!hydrated || closed || !wasAnnounced()) return null;

  return (
    <div className={styles.notice} role='status'>
      <p>Your account has been deleted.</p>
      <button
        type='button'
        aria-label='Close'
        onClick={() => {
          sessionStorage.removeItem(KEY);
          setClosed(true);
        }}
      >
        <X size={20} />
      </button>
    </div>
  );
}

export default AccountDeletedNotice;
