"use client";
import { createContext, useState, useEffect, useContext, ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

import { askForAccount } from "@/data/account";
import { supabase } from "@/utils/supabase/client";

interface UserContextType {
  user: User | null;
  /** Nobody has checked yet who this is. Until then `firstPaint.ts` goes by whether there is a sign-in cookie. */
  loading: boolean;
  setUser: (user: User | null) => void;
}

const defaultValue: UserContextType = {
  user: null,
  loading: true,
  setUser: () => {},
};

/** Coming back to the tab again and again asks the server only this often (ms). */
const ASK_EVERY = 10_000;

const UserContext = createContext<UserContextType>(defaultValue);

/** The copy of the account kept with the session can be behind, such as after the email was changed on another device. */
const newer = (current: User | null, next: User) =>
  current?.id === next.id && Date.parse(current.updated_at ?? "") > Date.parse(next.updated_at ?? "") ? current : next;

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    let askedAt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    // The account as it is now: its email may have been changed on another device. If it was deleted there, this signs out,
    // which the listener below hears.
    const ask = async () => {
      askedAt = Date.now();
      const account = await askForAccount();
      if (!isMounted || !account || account === "gone") return;
      setUser((current) => (current?.id !== account.id || account.updated_at === current.updated_at ? current : newer(current, account)));
    };

    // A tab can stay open for days, so it asks again when it comes back to the front.
    const askOnReturn = () => {
      clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = setTimeout(ask, Math.max(0, askedAt + ASK_EVERY - Date.now()));
    };
    document.addEventListener("visibilitychange", askOnReturn);

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      setUser((current) => (session?.user ? newer(current, session.user) : null));
      setLoading(false);
      // Later, because Supabase waits for this function before it answers anything else.
      if (event === "INITIAL_SESSION" && session) setTimeout(ask);
    });

    return () => {
      isMounted = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", askOnReturn);
      authListener.subscription.unsubscribe();
    };
  }, []);

  const contextValue = {
    user,
    loading,
    setUser,
  };

  return <UserContext.Provider value={contextValue}>{children}</UserContext.Provider>;
}

export function useUserContext() {
  return useContext(UserContext);
}
