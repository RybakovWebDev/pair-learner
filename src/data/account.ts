// The signed-in account itself: what the server knows about it, and changes to it.
import type { User } from "@supabase/supabase-js";

import { supabase } from "@/utils/supabase/client";

export const changeEmail = (email: string) => supabase.auth.updateUser({ email });

export const changePassword = (password: string) => supabase.auth.updateUser({ password });

/** Deletes the signed-in user's word pairs, tags and account (a database function; it can only delete its caller). */
export async function deleteOwnAccount() {
  isDeleting = true;
  try {
    return await supabase.rpc("delete_own_account");
  } finally {
    isDeleting = false;
  }
}

/** While the account is being deleted here, that it's gone is no news: the Account page signs out itself, with its notice. */
let isDeleting = false;

/** Asks the server for the account as it is now. "gone": it was deleted (on another device, say), and this browser is signed
 * out, which the library does by itself for a session that has ended, but not for this. Only the server's own word for it
 * counts: after any other answer, or none, this is `null` and nobody is signed out. */
export async function askForAccount(): Promise<User | "gone" | null> {
  try {
    const { session } = (await supabase.auth.getSession()).data;
    if (!session) return null;
    // With the token: without it, everything else that needs the session, such as saving a word, waits for this answer.
    const { data, error } = await supabase.auth.getUser(session.access_token);
    if (error?.code === "user_not_found") {
      const now = (await supabase.auth.getSession()).data.session;
      if (!isDeleting && now?.user.id === session.user.id) await supabase.auth.signOut({ scope: "local" });
      return "gone";
    }
    return data.user?.id === session.user.id ? data.user : null;
  } catch {
    return null;
  }
}
