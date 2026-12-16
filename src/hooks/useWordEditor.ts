"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { Pair, Tag } from "@/constants";
import {
  countPairs,
  deletePair,
  deletePairs,
  fetchPairsAfter,
  fetchPairsPage,
  insertPair,
  updatePair,
  type PageCursor,
} from "@/data/pairs";
import { isAccountFull } from "@/data/limits";
import { fetchTagsNewestFirst } from "@/data/tags";

/**
 * A pair as the editor holds it. `key` is its identity on the page (React key, DOM ids, which pair is being edited or
 * selected): the database id for loaded pairs, or `temp-<timestamp>` for a pair added here, kept after it's saved so
 * the row doesn't remount. `id` is always the database id, or null until the pair is saved.
 */
export type EditorPair = Omit<Pair, "id"> & { key: string; id: string | null };

/** A tag as the editor holds it, with the same `key` / `id` split as `EditorPair`. */
export type EditorTag = Omit<Tag, "id"> & { key: string; id: string | null };

export const toEditorPair = (pair: Pair): EditorPair => ({ ...pair, key: pair.id });
const pageCursor = (pair: Pair): PageCursor => ({ created_at: pair.created_at!, id: pair.id });
export const toEditorTag = (tag: Tag): EditorTag => ({ ...tag, key: tag.id });

/** `list` with the `removed` pairs back where they were in `before`: each one after the pair it used to follow, or else
 * before the one it used to precede. Pairs that weren't in `before` are left out. */
function putBack(list: EditorPair[], before: EditorPair[], removed: EditorPair[]) {
  const result = [...list];
  const positionOf = (pair: EditorPair) => result.findIndex((p) => p.key === pair.key);
  const removedKeys = new Set(removed.map((pair) => pair.key));

  before.forEach((pair, i) => {
    if (!removedKeys.has(pair.key) || positionOf(pair) !== -1) return;
    const previous = before.slice(0, i).findLast((p) => positionOf(p) !== -1);
    const next = before.slice(i + 1).find((p) => positionOf(p) !== -1);
    const position = previous ? positionOf(previous) + 1 : next ? positionOf(next) : result.length;
    result.splice(position, 0, pair);
  });
  return result;
}

/**
 * The Word Editor's data and editing state: the loaded pairs and tags, paging, the pair being edited or deleted,
 * multi-select, errors, and every handler that changes them. `EditWords` renders it. Editing, selection, errors and
 * the open tag list all refer to pairs by `key`; database calls use `id`.
 */
export function useWordEditor(user: User | null, scrollToSearch: () => void) {
  const [pairs, setPairs] = useState<EditorPair[]>([]);
  const [loadedPairs, setLoadedPairs] = useState<EditorPair[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [tags, setTags] = useState<EditorTag[]>([]);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [shakeEditButton, setShakeEditButton] = useState<string | null>(null);
  const [isAddingNewPair, setIsAddingNewPair] = useState(false);
  const [editing, setEditing] = useState("");
  const [pairTagsOpened, setPairTagsOpened] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [editedPair, setEditedPair] = useState<EditorPair | null>(null);
  const [errors, setErrors] = useState<{ [key: string]: { word1?: string; word2?: string; general?: string } }>({});
  const [dataLoaded, setDataLoaded] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  // Paging: the last pair loaded (the next page starts after it), and whether the last page was full (more to load).
  const [cursor, setCursor] = useState<PageCursor | null>(null);
  const [lastPageFull, setLastPageFull] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [multipleSelection, setMultipleSelection] = useState(false);
  const [selectedPairs, setSelectedPairs] = useState<string[]>([]);
  const [fetchError, setFetchError] = useState(false);

  // Every change to a pair goes to both lists: what's on screen (`pairs`, which may be search results) and the browse
  // list (`loadedPairs`, restored when the search is cleared). Each update finds its pairs by key, so a change to a search
  // result that isn't in the browse list leaves that list alone. (Clearing the search used to restore a stale list.)
  const updatePairs = useCallback((update: (prev: EditorPair[]) => EditorPair[]) => {
    setPairs(update);
    setLoadedPairs(update);
  }, []);

  const LIMIT = 30;

  // After an import of more than a page, the list starts again from its first page (see the effect below).
  const [reloadPending, setReloadPending] = useState(false);
  // Goes up when the list starts again, so that a "Load more" from before isn't added to the new list.
  const listVersion = useRef(0);

  const addImportedPairs = (imported: Pair[]) => {
    if (imported.length > LIMIT) {
      setReloadPending(true);
      return;
    }
    updatePairs((prevPairs) => [...imported.map(toEditorPair), ...prevPairs]);
    setTotalCount((count) => count + imported.length);
  };

  // Set once everything has loaded. The data can load twice (the user object changes when the session is confirmed), and a
  // failure of one load mustn't hide the list the other one brought.
  const hasLoaded = useRef(false);
  // Pairs whose delete was confirmed: a second click on Confirm, while the row fades out, must not count twice.
  const deletingPairs = useRef(new Set<string>());
  // New pairs being added or already added: a second Enter or click on Confirm must not add the pair again.
  const addedPairs = useRef(new Set<string>());

  const clearAllErrors = useCallback(() => {
    setErrors({});
  }, []);

  const fetchAndUpdateData = useCallback(async () => {
    if (!user) return;
    const showFetchError = () => {
      if (!hasLoaded.current) setFetchError(true);
    };
    try {
      const { count: totalCount, error: countError } = await countPairs(user.id);

      if (countError) {
        console.error("Error fetching count:", countError);
        showFetchError();
        return;
      }

      setTotalCount(totalCount || 0);
      const { data: pairsData, error: pairsError } = await fetchPairsPage(user.id, 0, LIMIT - 1);

      if (pairsError) {
        console.error("Error fetching word pairs:", pairsError);
        showFetchError();
        return;
      }

      const updatedPairsData = pairsData.map(toEditorPair);

      setPairs(updatedPairsData);
      setLoadedPairs(updatedPairsData);
      setHasMore(pairsData.length === LIMIT);
      setLastPageFull(pairsData.length === LIMIT);
      setCursor(pairsData.length ? pageCursor(pairsData[pairsData.length - 1]) : null);

      const { data: tagsData, error: tagsError } = await fetchTagsNewestFirst(user.id);

      if (tagsError) {
        console.error("Error fetching user tags:", tagsError);
        showFetchError();
        return;
      }

      setTags(tagsData.map(toEditorTag));

      hasLoaded.current = true;
      setFetchError(false);
    } catch (error) {
      console.error("Unexpected error:", error);
      showFetchError();
      return;
    }
    setDataLoaded(true);
    setTagsLoading(false);
  }, [user]);

  useEffect(() => {
    if (user && !dataLoaded) {
      fetchAndUpdateData();
    }
  }, [user, dataLoaded, fetchAndUpdateData]);

  // Waits while a pair is being edited or searched for: its row may not be on the first page, and what's typed would go.
  const canReload = reloadPending && !editing && !isAddingNewPair && !searchQuery && !isSearching;
  useEffect(() => {
    if (!user || !canReload) return;
    let cancelled = false;

    const reloadList = async () => {
      const [{ count, error: countError }, { data, error: pairsError }] = await Promise.all([
        countPairs(user.id),
        fetchPairsPage(user.id, 0, LIMIT - 1),
      ]);
      if (cancelled) return;
      setReloadPending(false);

      if (countError || pairsError) {
        console.error("Error showing the imported pairs:", countError ?? pairsError);
        setFetchError(true);
        return;
      }

      listVersion.current++;
      const firstPage = data.map(toEditorPair);
      setPairs(firstPage);
      setLoadedPairs(firstPage);
      setTotalCount(count ?? 0);
      setHasMore(data.length === LIMIT);
      setLastPageFull(data.length === LIMIT);
      setCursor(data.length ? pageCursor(data[data.length - 1]) : null);
      setSelectedPairs((prev) => prev.filter((key) => firstPage.some((pair) => pair.key === key)));
    };
    reloadList();

    return () => {
      cancelled = true;
    };
  }, [user, canReload]);

  // Switching between the Words and Tags sections closes any edit, tag list or multi-select.
  const resetForSectionChange = () => {
    setPairTagsOpened("");
    setEditing("");
    setEditedPair(null);
    if (multipleSelection) {
      setSelectedPairs([]);
      setMultipleSelection(false);
    }
  };

  const handleMultipleSelection = () => {
    setMultipleSelection((prev) => !prev);
    if (multipleSelection) {
      setSelectedPairs([]);
    }
  };

  const handleMultipleDelete = useCallback(async () => {
    if (selectedPairs.length === 0 || !user) return;

    const pairsToDelete = pairs.filter((pair) => selectedPairs.includes(pair.key));

    const unsavedPairs = pairsToDelete.filter((pair) => pair.id === null);
    const dbPairs = pairsToDelete.filter((pair) => pair.id !== null);

    updatePairs((prevPairs) => prevPairs.filter((pair) => !selectedPairs.includes(pair.key)));
    setTotalCount(totalCount - pairsToDelete.length);

    if (unsavedPairs.length > 0 && unsavedPairs.some((p) => p.key === editedPair?.key)) {
      setIsAddingNewPair(false);
      setEditing("");
      setEditedPair(null);
    }

    if (dbPairs.length > 0) {
      const { error, deletedIds } = await deletePairs(dbPairs.map((pair) => pair.id!));

      if (error) {
        console.error("Error deleting pairs:", error);
        const notDeleted = dbPairs.filter((pair) => !deletedIds.includes(pair.id!));
        setPairs((prevPairs) => putBack(prevPairs, pairs, notDeleted));
        setLoadedPairs((prevPairs) => putBack(prevPairs, loadedPairs, notDeleted));
        setTotalCount(totalCount - deletedIds.length);
      }
    }

    setSelectedPairs([]);
    setMultipleSelection(false);
  }, [selectedPairs, pairs, loadedPairs, user, totalCount, editedPair, updatePairs]);

  const handleTogglePairSelection = useCallback((pairId: string) => {
    setSelectedPairs((prev) => {
      if (prev.includes(pairId)) {
        return prev.filter((id) => id !== pairId);
      } else {
        return [...prev, pairId];
      }
    });
  }, []);

  const handleAdd = async () => {
    if (!user || isAddingNewPair) return;

    if (editing && editedPair) {
      const saved = await handleEditSave(editedPair);
      if (!saved) return;
    }

    scrollToSearch();

    // eslint-disable-next-line react-hooks/purity -- runs in a click handler, not during render
    const key = "temp-" + Date.now();
    const newPair: EditorPair = {
      key,
      id: null,
      word1: "",
      word2: "",
      tag_ids: [],
      user_id: user.id,
    };

    updatePairs((prevPairs) => [newPair, ...prevPairs]);
    clearAllErrors();
    setPairTagsOpened(key);
    setEditing(key);
    setEditedPair(newPair);
    setConfirmDelete("");
    setTotalCount(totalCount + 1);
    setIsAddingNewPair(true);
  };

  /** Saves the pair and closes its edit. If it can't be saved, shows why, leaves it open with what was typed, and returns
   * false, so that callers don't move on to another pair. */
  const handleEditSave = useCallback(
    async (pairToSave: EditorPair): Promise<boolean> => {
      if (!user) return false;

      const trimmedWord1 = pairToSave.word1.trim();
      const trimmedWord2 = pairToSave.word2.trim();

      if (trimmedWord1 === "" || trimmedWord2 === "") {
        setErrors({
          [pairToSave.key]: {
            word1: trimmedWord1 === "" ? "Word 1 cannot be empty" : undefined,
            word2: trimmedWord2 === "" ? "Word 2 cannot be empty" : undefined,
          },
        });
        return false;
      }

      const { key, id, ...pairDataToSave } = pairToSave;
      const updatedPair = {
        ...pairDataToSave,
        word1: trimmedWord1,
        word2: trimmedWord2,
      };

      if (id === null) {
        if (addedPairs.current.has(key)) return false;
        addedPairs.current.add(key);
        const { data, error } = await insertPair(updatedPair);

        if (error) {
          console.error("Error adding new pair:", error);
          setErrors({
            [key]: {
              general: isAccountFull(error)
                ? "Your library is full. It can hold 25,000 pairs."
                : "Failed to add new pair. Please try again.",
            },
          });
          addedPairs.current.delete(key);
          return false;
        } else if (data && data[0]) {
          // The saved row has its database id; the pair keeps its key.
          updatePairs((prevPairs) => prevPairs.map((pair) => (pair.key === key ? { ...data[0], key } : pair)));
          clearAllErrors();

          scrollToSearch();
        }
      } else {
        const { error } = await updatePair(id, updatedPair);

        if (error) {
          console.error("Error updating pair:", error);
          setErrors({ [key]: { general: "Failed to update pair. Please try again." } });
          return false;
        }
        updatePairs((prevPairs) => prevPairs.map((pair) => (pair.key === key ? { ...updatedPair, key, id } : pair)));
        clearAllErrors();
      }

      setPairTagsOpened("");
      setEditing("");
      setEditedPair(null);
      setIsAddingNewPair(false);
      return true;
    },
    [user, clearAllErrors, scrollToSearch, updatePairs],
  );

  const handleEditConfirm = useCallback(() => {
    if (!user || !editedPair) return;

    handleEditSave(editedPair);
  }, [user, editedPair, handleEditSave]);

  const handleEditStart = useCallback(
    (pair: EditorPair) => {
      if (editing && editedPair) {
        if (editedPair.id === null) {
          updatePairs((prevPairs) => prevPairs.filter((p) => p.key !== editedPair.key));
          setTotalCount(totalCount - 1);
          setIsAddingNewPair(false);
          setEditing(pair.key);
          setEditedPair({ ...pair, tag_ids: [...pair.tag_ids] });
          setPairTagsOpened((prev) => (prev !== pair.key ? pair.key : prev));
          setConfirmDelete("");
          clearAllErrors();
        } else {
          handleEditSave(editedPair).then((saved) => {
            if (!saved) return;
            setEditing(pair.key);
            setEditedPair({ ...pair, tag_ids: [...pair.tag_ids] });
            setPairTagsOpened((prev) => (prev !== pair.key ? pair.key : prev));
            setConfirmDelete("");
            clearAllErrors();
          });
        }
      } else {
        setEditing(pair.key);
        setEditedPair({ ...pair, tag_ids: [...pair.tag_ids] });
        setPairTagsOpened((prev) => (prev !== pair.key ? pair.key : prev));
        setConfirmDelete("");
        clearAllErrors();
      }
    },
    [editing, editedPair, handleEditSave, clearAllErrors, totalCount, updatePairs],
  );

  const handleEditCancel = useCallback(() => {
    if (editedPair) {
      if (editedPair.id === null) {
        updatePairs((prevPairs) => prevPairs.filter((pair) => pair.key !== editedPair.key));
        setTotalCount(totalCount - 1);
      }
    }
    setEditing("");
    setEditedPair(null);
    setIsAddingNewPair(false);
  }, [editedPair, totalCount, updatePairs]);

  const handleDeleteStart = useCallback(
    (pair: EditorPair) => {
      if (editing && editedPair) {
        if (editedPair.id === null) {
          updatePairs((prevPairs) => prevPairs.filter((p) => p.key !== editedPair.key));
          setTotalCount(totalCount - 1);
          setIsAddingNewPair(false);
          setEditing("");
          setEditedPair(null);
        } else if (editedPair.key !== pair.key) {
          // Saving closes the other pair's edit; if that fails, it stays open with its message.
          clearAllErrors();
          setConfirmDelete(pair.key);
          handleEditSave(editedPair);
          return;
        } else {
          handleEditSave(editedPair);
        }
      }
      setEditing("");
      clearAllErrors();
      setConfirmDelete(pair.key);
    },
    [editing, editedPair, handleEditSave, clearAllErrors, totalCount, updatePairs],
  );

  const handleConfirmDelete = useCallback(
    async (key: string) => {
      const pairToDelete = pairs.find((pair) => pair.key === key);

      if (!pairToDelete) {
        console.error("Pair not found for deletion");
        return;
      }
      if (deletingPairs.current.has(key)) return;
      deletingPairs.current.add(key);

      updatePairs((prevPairs) => prevPairs.filter((pair) => pair.key !== key));
      setTotalCount((count) => count - 1);

      setSelectedPairs((prev) => prev.filter((pairKey) => pairKey !== key));

      if (pairToDelete.id === null) {
        setIsAddingNewPair(false);
        setConfirmDelete("");
        return;
      }

      const { error } = await deletePair(pairToDelete.id);

      if (error) {
        console.error("Error deleting pair:", error);
        setErrors({ [key]: { general: "Failed to delete pair. Please try again." } });
        setPairs((prevPairs) => putBack(prevPairs, pairs, [pairToDelete]));
        setLoadedPairs((prevPairs) => putBack(prevPairs, loadedPairs, [pairToDelete]));
        setTotalCount((count) => count + 1);
        deletingPairs.current.delete(key);
      } else {
        setErrors({});
      }
      setConfirmDelete("");
    },
    [pairs, loadedPairs, updatePairs],
  );

  const handleCancelDelete = () => {
    setConfirmDelete("");
  };

  const handleInputChange = (field: keyof EditorPair, value: string) => {
    if (editedPair) {
      setEditedPair({ ...editedPair, [field]: value });
      setErrors((prev) => ({
        ...prev,
        [editedPair.key]: { ...prev[editedPair.key], [field]: undefined },
      }));
    }
  };

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>, field: "word1" | "word2") => {
      if (editing && editedPair) {
        if (e.key === "Enter" || e.key === "Return") {
          e.preventDefault();

          if (field === "word1") {
            const nextInput = document.getElementById(`word2-${editedPair.key}`);
            nextInput?.focus();
          } else {
            handleEditSave(editedPair);
          }
        } else if (e.key === "Escape") {
          e.preventDefault();
          handleEditCancel();
        }
      }
    },
    [editing, editedPair, handleEditSave, handleEditCancel],
  );

  const handleDisabledInputClick = useCallback(
    (e: React.MouseEvent, pairId: string) => {
      e.stopPropagation();
      if (editing !== pairId) {
        setShakeEditButton(pairId);
        setTimeout(() => setShakeEditButton(null), 500);
      }
    },
    [editing],
  );

  const handlePairTagsOpen = (pairId: string) => {
    setPairTagsOpened((prev) => (prev !== pairId ? pairId : ""));
  };

  const handleTagToggle = (pairId: string, tagId: string) => {
    // `tagId` is the tag's database id, or its key while it's unsaved.
    const tag = tags.find((t) => t.id === tagId || t.key === tagId);
    const realTagId = tag?.id ?? tagId;

    if (editing === pairId && editedPair) {
      const updatedTagIds = editedPair.tag_ids.includes(realTagId)
        ? editedPair.tag_ids.filter((id) => id !== realTagId)
        : [...editedPair.tag_ids, realTagId];

      setEditedPair({ ...editedPair, tag_ids: updatedTagIds });
    } else {
      setShakeEditButton(pairId);
      setTimeout(() => setShakeEditButton(null), 500);
    }
  };

  const handleLoadMore = useCallback(async () => {
    if (!user || isSearching || !cursor) return;
    const version = listVersion.current;

    try {
      const { data: pairsData, error: pairsError } = await fetchPairsAfter(user.id, cursor, LIMIT);

      if (pairsError) {
        console.error("Error fetching more pairs:", pairsError);
        return;
      }
      if (version !== listVersion.current) return;

      const updatedPairsData = pairsData.map(toEditorPair);

      setPairs((prev) => [...prev, ...updatedPairsData]);
      setLoadedPairs((prev) => [...prev, ...updatedPairsData]);
      setHasMore(pairsData.length === LIMIT);
      setLastPageFull(pairsData.length === LIMIT);
      if (pairsData.length) setCursor(pageCursor(pairsData[pairsData.length - 1]));
    } catch (error) {
      console.error("Error loading more pairs:", error);
    }
  }, [user, cursor, isSearching]);

  return {
    pairs,
    setPairs,
    updatePairs,
    addImportedPairs,
    loadedPairs,
    totalCount,
    tags,
    setTags,
    tagsLoading,
    setTagsLoading,
    isImporting,
    setIsImporting,
    shakeEditButton,
    isAddingNewPair,
    editing,
    pairTagsOpened,
    confirmDelete,
    searchQuery,
    setSearchQuery,
    editedPair,
    errors,
    hasMore,
    setHasMore,
    lastPageFull,
    isSearching,
    setIsSearching,
    multipleSelection,
    selectedPairs,
    fetchError,
    setFetchError,
    fetchAndUpdateData,
    resetForSectionChange,
    handleMultipleSelection,
    handleMultipleDelete,
    handleTogglePairSelection,
    handleAdd,
    handleEditConfirm,
    handleEditStart,
    handleEditCancel,
    handleDeleteStart,
    handleConfirmDelete,
    handleCancelDelete,
    handleInputChange,
    handleKeyDown,
    handleDisabledInputClick,
    handlePairTagsOpen,
    handleTagToggle,
    handleLoadMore,
  };
}
