// Every query on the `tags` table. Each function returns the Supabase query itself, so callers await it and get
// `{ data, error }` as before.
import type { Tag } from "@/constants";
import { containsPattern } from "@/data/pairs";
import { supabase } from "@/utils/supabase/client";

const tags = () => supabase.from("tags");

/** The user's tags, in the order the database returns them (the game's tag filter). */
export const fetchTags = (userId: string) => tags().select("*").eq("user_id", userId);

/** The user's tags, newest first (the Word Editor). */
export const fetchTagsNewestFirst = (userId: string) =>
  tags().select("*").eq("user_id", userId).order("created_at", { ascending: false });

/** Ids of the user's tags whose name contains `query`, ignoring case. */
export const findTagIdsByName = (userId: string, query: string) =>
  tags().select("id").ilike("name", containsPattern(query)).eq("user_id", userId);

/** Adds a tag under an id made here (`newId`) and returns the inserted row (as a one-item array). */
export const insertTag = (id: string, userId: string, name: string) => tags().insert({ id, name, user_id: userId }).select();

export const renameTag = (id: string, name: string) => tags().update({ name }).eq("id", id);

/** Deletes every tag the user has. */
export const deleteAllTags = (userId: string) => tags().delete().eq("user_id", userId);

/** Deletes a tag and returns its row (as a one-item array), to be able to bring it back. */
export const deleteTag = (id: string) => tags().delete().eq("id", id).select();

/** Puts a deleted tag's row back. */
export const restoreTag = (row: Tag) => tags().insert(row).select();
