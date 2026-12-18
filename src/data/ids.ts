// Ids for new rows are made here, not by the database: when the answer to an insert gets lost (a phone going through a
// tunnel), trying again with the same id can't store the row a second time.
import type { PostgrestError } from "@supabase/supabase-js";

/** A random uuid. `crypto.randomUUID` only exists on https and localhost, and a phone opens the dev server by its address. */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}

/** Whether an insert was refused because this very row is there already: an earlier try arrived, only its answer didn't. */
export const isStoredAlready = (error: PostgrestError) => error.code === "23505" && error.message.includes("_pkey");

/** Whether a failed request may have been carried out all the same: the database itself never answered. */
export const mayHaveArrived = (error: PostgrestError) => !error.code;

/** Two pairs are the same when both words are exactly the same (combining a browser's words into an account, restoring a
 * library file). */
export const pairKey = (pair: { word1: string; word2: string }) => `${pair.word1}\u0000${pair.word2}`;
