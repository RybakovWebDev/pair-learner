// Changes to the signed-in account itself.
import { supabase } from "@/utils/supabase/client";

export const changeEmail = (email: string) => supabase.auth.updateUser({ email });

export const changePassword = (password: string) => supabase.auth.updateUser({ password });

/** Deletes the signed-in user's word pairs, tags and account (a database function; it can only delete its caller). */
export const deleteOwnAccount = () => supabase.rpc("delete_own_account");
