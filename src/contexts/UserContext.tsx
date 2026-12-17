"use client";
import { createContext, useState, useEffect, useContext, ReactNode } from "react";
import type { User } from "@supabase/supabase-js";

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

const UserContext = createContext<UserContextType>(defaultValue);

/** The copy of the account kept with the session can be behind, such as after the email was changed on another device. */
const newer = (current: User | null, next: User) =>
  current?.id === next.id && Date.parse(current.updated_at ?? "") > Date.parse(next.updated_at ?? "") ? current : next;

export function UserProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;
      setUser((current) => (session?.user ? newer(current, session.user) : null));
      setLoading(false);
      // Then the account as it is now. Later, because Supabase waits for this function before it answers anything else.
      if (event !== "INITIAL_SESSION" || !session) return;
      setTimeout(async () => {
        const { data } = await supabase.auth.getUser();
        if (isMounted && data.user) setUser((current) => current && (data.user.updated_at === current.updated_at ? current : newer(current, data.user)));
      });
    });

    return () => {
      isMounted = false;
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
