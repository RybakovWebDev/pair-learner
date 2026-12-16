"use client";
import { useCallback, useEffect, useRef } from "react";

import styles from "./EditWordsSearch.module.css";

import { Search } from "react-feather";

import { User } from "@supabase/supabase-js";
import { searchPairs } from "@/data/pairs";
import { findTagIdsByName } from "@/data/tags";
import { toEditorPair, type EditorPair } from "@/hooks/useWordEditor";

interface EditWordsSearchProps {
  user: User | null;
  tagsLoading: boolean;
  isImporting: boolean;
  isSearching: boolean;
  setIsSearching: (isSearching: boolean) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  setPairs: React.Dispatch<React.SetStateAction<EditorPair[]>>;
  loadedPairs: EditorPair[];
  setHasMore: (hasMore: boolean) => void;
  /** Whether the last page loaded before the search was full, i.e. there's more to load. */
  lastPageFull: boolean;
  searchInputRef: React.RefObject<HTMLDivElement | null>;
}

const EditWordsSearch = ({
  user,
  tagsLoading,
  isImporting,
  setIsSearching,
  searchQuery,
  setSearchQuery,
  setPairs,
  loadedPairs,
  setHasMore,
  lastPageFull,
  searchInputRef,
}: EditWordsSearchProps) => {
  const searchTimeoutRef = useRef<NodeJS.Timeout>(null);

  // The browse list as it is when a search finishes, which can be a second after the typing that started it.
  const loadedPairsRef = useRef(loadedPairs);
  useEffect(() => {
    loadedPairsRef.current = loadedPairs;
  }, [loadedPairs]);

  const handleSearch = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const query = e.target.value;
      setSearchQuery(query);

      if (!user) return;

      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }

      searchTimeoutRef.current = setTimeout(async () => {
        setIsSearching(true);
        setPairs([]);

        await new Promise((resolve) => setTimeout(resolve, 300));

        if (query) {
          try {
            const { data: matchingTags, error: tagError } = await findTagIdsByName(user.id, query);

            if (tagError) {
              console.error("Error searching tags:", tagError);
              setIsSearching(false);
              return;
            }

            const matchingTagIds = matchingTags.map((tag) => tag.id);

            const { data, error } = await searchPairs(user.id, query, matchingTagIds);

            if (error) {
              console.error("Error searching pairs:", error);
              setIsSearching(false);
              return;
            }

            // A pair that's also in the browse list keeps its key from there (a pair added in this session has a
            // temporary one), so a change to the search result reaches both lists.
            const loadedKeys = new Map(loadedPairsRef.current.map((pair) => [pair.id, pair.key]));
            setPairs((data ?? []).map((pair) => ({ ...toEditorPair(pair), key: loadedKeys.get(pair.id) ?? pair.id })));
            setHasMore(false);
          } catch (error) {
            console.error("Search error:", error);
          }
        } else {
          setPairs(loadedPairsRef.current);
          setHasMore(lastPageFull);
        }

        setIsSearching(false);
      }, 500);
    },
    [user, lastPageFull, setPairs, setHasMore, setIsSearching, setSearchQuery]
  );

  useEffect(() => {
    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, []);

  return (
    <div className={styles.searchWrapper} ref={searchInputRef} data-loading={tagsLoading || undefined}>
      <label htmlFor='search-input' className={styles.visuallyHidden}>
        Search by word or tag
      </label>
      <Search />
      <input
        id='search-input'
        className={styles.search}
        type='search'
        placeholder='Search pairs by word or tag'
        maxLength={25}
        onChange={handleSearch}
        disabled={!user || tagsLoading || isImporting}
        value={searchQuery}
      />
    </div>
  );
};

export default EditWordsSearch;
