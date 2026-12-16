// The database refuses an insert that would bring an account over 25,000 pairs or 200 tags.
import type { PostgrestError } from "@supabase/supabase-js";

/** Whether an insert was refused because the account is full. The code alone doesn't tell: a word that's too long has the
 * same one. */
export const isAccountFull = (error: PostgrestError) =>
  error.code === "23514" && error.message.includes("reached its limit");
