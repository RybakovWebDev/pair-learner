// Moving words between this browser and an account, as the app does (`AccountTransfer.swift`). Signing in with words in
// the browser offers "Combine them" (they go into the account: a pair with exactly the same two words as one there is
// skipped, a tag with the same name becomes the account's tag) or "Use my account's words" (the browser's are deleted).
// Signing out offers to keep a copy of the account's words in the browser.
import type { Pair, Tag } from "@/constants";
import { askForAccount } from "@/data/account";
import { isStoredAlready, newId, pairKey } from "@/data/ids";
import { cloudLibrary } from "@/data/library";
import { clearLocalLibrary, localLibrary, replaceLocalLibrary } from "@/data/localLibrary";

const BATCH = 1000;

/** What combining would bring: new pairs and tags for the account, with the browser's tags given the account's ids. A
 * second run finds everything there already, so trying again after a failure adds nothing twice. Everything gets a new
 * id: a copy kept at sign-out has the ids of rows that are still in that account, which the database would refuse. */
export function planCombine(local: { pairs: Pair[]; tags: Tag[] }, account: { pairs: Pair[]; tags: Tag[] }, userId: string) {
  const accountTagByName = new Map(account.tags.map((tag) => [tag.name, tag.id]));
  const newTags: Tag[] = [];
  const tagId = new Map<string, string>();
  for (const tag of local.tags) {
    const existing = accountTagByName.get(tag.name);
    if (existing) tagId.set(tag.id, existing);
    else {
      const id = newId();
      newTags.push({ ...tag, id, user_id: userId });
      tagId.set(tag.id, id);
      accountTagByName.set(tag.name, id);
    }
  }
  const there = new Set(account.pairs.map(pairKey));
  const newPairs = local.pairs
    .filter((pair) => !there.has(pairKey(pair)))
    .map((pair) => ({
      ...pair,
      id: newId(),
      user_id: userId,
      tag_ids: [...new Set((pair.tag_ids ?? []).flatMap((id) => (tagId.has(id) ? [tagId.get(id)!] : [])))],
    }));
  return { newTags, newPairs, skipped: local.pairs.length - newPairs.length };
}

/** Puts the browser's words into the account, then empties the browser. Nothing is deleted before everything is in. */
export async function combineIntoAccount(userId: string) {
  // An account deleted on another device takes words for up to an hour more, and they'd be lost.
  if ((await askForAccount()) === "gone") return { error: new Error("The account was deleted.") };
  const local = localLibrary();
  const account = cloudLibrary(userId);
  const [lp, lt, ap, at] = await Promise.all([local.fetchAllPairs(), local.fetchTags(), account.fetchAllPairs(), account.fetchTags()]);
  const failed = lp.error ?? lt.error ?? ap.error ?? at.error;
  if (failed) return { error: failed };
  const plan = planCombine({ pairs: lp.data!, tags: lt.data! }, { pairs: ap.data!, tags: at.data! }, userId);
  for (const tag of plan.newTags) {
    const { error } = await account.insertTag(tag.id, tag.name);
    if (error && !isStoredAlready(error)) return { error };
  }
  // Oldest first, so that the account lists them in the browser's order.
  const pairs = [...plan.newPairs].reverse();
  for (let from = 0; from < pairs.length; from += BATCH) {
    const { error } = await account.insertPairs(pairs.slice(from, from + BATCH));
    if (error) return { error };
  }
  const cleared = await clearLocalLibrary();
  return { error: cleared.error, added: plan.newPairs.length, skipped: plan.skipped };
}

/** Empties the browser, to go on with the account's words only. Not when the account was deleted on another device. */
export async function dropBrowserWords() {
  if ((await askForAccount()) === "gone") return { error: new Error("The account was deleted.") };
  return clearLocalLibrary();
}

/** Keeps a copy of the account's words in this browser, in place of anything there (signing out). */
export async function copyAccountToBrowser(userId: string) {
  const account = cloudLibrary(userId);
  const [pairs, tags] = await Promise.all([account.fetchAllPairs(), account.fetchTags()]);
  const failed = pairs.error ?? tags.error;
  if (failed) return { error: failed };
  return replaceLocalLibrary(pairs.data!, tags.data!);
}
