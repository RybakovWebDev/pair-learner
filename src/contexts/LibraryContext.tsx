"use client";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Cookies from "js-cookie";

import { useUserContext } from "./UserContext";
import { cloudLibrary, type Library } from "@/data/library";
import { askToKeepStorage, localCounts, localLibrary } from "@/data/localLibrary";
import { LOCAL_COOKIE } from "@/data/localMode";
import { withReceipts } from "@/data/starter";
import { combineIntoAccount, dropBrowserWords } from "@/data/transfer";
import { supabase } from "@/utils/supabase/client";

// Which library the pages work on: the account's when someone is signed in, this browser's in "Local only" mode, or none
// (the home page then offers both ways in). Signing in while the browser has words of its own asks first what to do with
// them (`LibraryChoice`), and until that's answered no page gets a library.

/** Remembers "Local only". The cookie is for `firstPaint.ts`, which draws the right page before React runs; localStorage
 * keeps it when Safari drops a cookie set by a script (after 7 days). */
const LOCAL_KEY = "pl-local-mode";

const remembersLocal = () => {
  try {
    return localStorage.getItem(LOCAL_KEY) === "1" || Cookies.get(LOCAL_COOKIE) === "1";
  } catch {
    return false;
  }
};

// The choice as a small store: read once from the browser, then changed here, so every reader sees the same.
let localChoice: boolean | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const readChoice = () => (localChoice ??= remembersLocal());
/** Before React has taken over the page, the choice isn't known (the page was made without it). */
const unknownChoice = () => null;

function rememberLocal(on: boolean) {
  try {
    if (on) localStorage.setItem(LOCAL_KEY, "1");
    else localStorage.removeItem(LOCAL_KEY);
  } catch {}
  if (on) Cookies.set(LOCAL_COOKIE, "1", { expires: 400, sameSite: "lax" });
  else Cookies.remove(LOCAL_COOKIE);
  document.documentElement.toggleAttribute("data-local", on);
  localChoice = on;
  listeners.forEach((listener) => listener());
}

/** The question asked on signing in with words in this browser. */
export interface SignInQuestion {
  browserPairs: number;
  browserTags: number;
  accountPairs: number;
  accountTags: number;
  busy: boolean;
  error: string | null;
}

interface LibraryValue {
  library: Library | null;
  mode: "cloud" | "local" | null;
  /** Not known yet: who this is, or whether the browser's words are to go into the account. */
  loading: boolean;
  /** Starts using the site without an account. */
  startLocal: () => void;
  /** Leaves "Local only" (signing in takes over; or a copy kept at sign-out). */
  setLocal: (on: boolean) => void;
  /** The pages are shown with this browser's library only for the tour taken from the home page, before a way of using
   * the site was chosen (the app's `isPreviewingForTour`). Nothing is remembered: the home page comes back after it. */
  isPreview: boolean;
  setPreview: (on: boolean) => void;
  question: SignInQuestion | null;
  answer: (choice: "combine" | "account" | "stay-out") => Promise<void>;
}

const LibraryContext = createContext<LibraryValue>({
  library: null,
  mode: null,
  loading: true,
  startLocal: () => {},
  setLocal: () => {},
  isPreview: false,
  setPreview: () => {},
  question: null,
  answer: async () => {},
});

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { user, loading: userLoading, setUser } = useUserContext();
  const isLocal = useSyncExternalStore<boolean | null>(subscribe, readChoice, unknownChoice);
  /** The account whose words are settled with the browser's: answered, or found to need no question. */
  const [settledFor, setSettledFor] = useState<string | null>(null);
  const [question, setQuestion] = useState<SignInQuestion | null>(null);
  const [wantsPreview, setPreview] = useState(false);

  const userId = user?.id ?? null;
  // The same objects while nothing changes, so the pages don't start over.
  // Each keeps this browser's note of which pairs a starter pack made in step with what's done to them (`withReceipts`).
  const cloud = useMemo(() => (userId ? withReceipts(cloudLibrary(userId)) : null), [userId]);
  const local = useMemo(() => withReceipts(localLibrary()), []);

  // Words get into this browser only in "Local only" (or kept at sign-out, which turns it on): without it there's
  // nothing to ask, and a signed-in page loads as it always has.
  const isSettled = !!userId && (isLocal === false || settledFor === userId);

  useEffect(() => {
    if (!userId || isLocal !== true || settledFor === userId) return;
    let isCurrent = true;
    (async () => {
      const counts = await localCounts();
      if (!isCurrent) return;
      if (!counts || counts.pairs + counts.tags === 0) {
        rememberLocal(false);
                setSettledFor(userId);
        return;
      }
      const { count, error } = await cloudLibrary(userId).countPairs();
      const { data: tags } = await cloudLibrary(userId).fetchTags();
      if (!isCurrent) return;
      if (!error && count === 0 && tags?.length === 0) {
        // An empty account just takes the browser's words.
        setQuestion({ browserPairs: counts.pairs, browserTags: counts.tags, accountPairs: 0, accountTags: 0, busy: true, error: null });
        const result = await combineIntoAccount(userId);
        if (!isCurrent) return;
        if (!result.error) {
          rememberLocal(false);
                    setQuestion(null);
          setSettledFor(userId);
          return;
        }
      }
      setQuestion({
        browserPairs: counts.pairs,
        browserTags: counts.tags,
        accountPairs: count ?? 0,
        accountTags: tags?.length ?? 0,
        busy: false,
        error: null,
      });
    })();
    return () => {
      isCurrent = false;
      // Signed out without an answer (the account was deleted on another device, or another tab signed out): nothing to ask.
      setQuestion(null);
    };
  }, [userId, settledFor, isLocal]);

  const answer = useCallback(
    async (choice: "combine" | "account" | "stay-out") => {
      if (!userId) return;
      setQuestion((q) => q && { ...q, busy: true, error: null });
      if (choice === "stay-out") {
        // Only on this device: other places where this account is signed in stay signed in.
        const { error } = await supabase.auth.signOut({ scope: "local" });
        if (error) return setQuestion((q) => q && { ...q, busy: false, error: error.message });
        setQuestion(null);
        setUser(null);
        return;
      }
      const { error } = choice === "combine" ? await combineIntoAccount(userId) : await dropBrowserWords();
      if (error) {
        console.error("Settling the browser's words:", error);
        return setQuestion((q) => q && { ...q, busy: false, error: "failed" });
      }
      rememberLocal(false);
            setQuestion(null);
      setSettledFor(userId);
    },
    [userId, setUser],
  );

  const startLocal = useCallback(() => {
    rememberLocal(true);
        void askToKeepStorage();
  }, []);

  const setLocal = useCallback((on: boolean) => {
    rememberLocal(on);
  }, []);

  const value = useMemo<LibraryValue>(() => {
    const base = { startLocal, setLocal, isPreview: false, setPreview, question, answer };
    if (userLoading || isLocal === null) return { ...base, library: null, mode: null, loading: true };
    if (userId) {
      return { ...base, library: isSettled ? cloud : null, mode: "cloud", loading: !isSettled };
    }
    if (isLocal) return { ...base, library: local, mode: "local", loading: false };
    if (wantsPreview) return { ...base, library: local, mode: "local", loading: false, isPreview: true };
    return { ...base, library: null, mode: null, loading: false };
  }, [userLoading, isLocal, userId, isSettled, cloud, local, startLocal, setLocal, wantsPreview, question, answer]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export const useLibrary = () => useContext(LibraryContext);
