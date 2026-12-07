"use client";
import { useCallback, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";

import { Pair, Tag } from "@/constants";
import { countPairs, deletePair, deletePairs, fetchPairsPage, insertPair, updatePair } from "@/data/pairs";
import { fetchTagsNewestFirst } from "@/data/tags";

/**
 * The Word Editor's data and editing state: the loaded pairs and tags, paging, the pair being edited or deleted,
 * multi-select, errors, and every handler that changes them. `EditWords` renders it.
 *
 * Temp ids: a new, unsaved pair has `id = "temp-<timestamp>"`. After it's saved, `id` keeps the temp id (a stable
 * React key) and `tempId` holds the real database id. For loaded pairs `tempId === id`.
 */
export function useWordEditor(user: User | null, scrollToSearch: () => void) {
  const [pairs, setPairs] = useState<(Pair & { tempId?: string })[]>([]);
  const [loadedPairs, setLoadedPairs] = useState<(Pair & { tempId?: string })[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [tags, setTags] = useState<(Tag & { tempId?: string })[]>([]);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [isImporting, setIsImporting] = useState(false);
  const [shakeEditButton, setShakeEditButton] = useState<string | null>(null);
  const [isAddingNewPair, setIsAddingNewPair] = useState(false);
  const [editing, setEditing] = useState("");
  const [pairTagsOpened, setPairTagsOpened] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [editedPair, setEditedPair] = useState<(Pair & { tempId?: string }) | null>(null);
  const [errors, setErrors] = useState<{ [key: string]: { word1?: string; word2?: string; general?: string } }>({});
  const [dataLoaded, setDataLoaded] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);
  const [isSearching, setIsSearching] = useState(false);
  const [multipleSelection, setMultipleSelection] = useState(false);
  const [selectedPairs, setSelectedPairs] = useState<string[]>([]);
  const [fetchError, setFetchError] = useState(false);

  const LIMIT = 30;

  const clearAllErrors = useCallback(() => {
    setErrors({});
  }, []);

  const fetchAndUpdateData = useCallback(async () => {
    if (!user) return;
    try {
      const { count: totalCount, error: countError } = await countPairs(user.id);

      if (countError) {
        console.error("Error fetching count:", countError);
        setFetchError(true);
        return;
      }

      setTotalCount(totalCount || 0);
      const { data: pairsData, error: pairsError } = await fetchPairsPage(user.id, 0, LIMIT - 1);

      if (pairsError) {
        console.error("Error fetching word pairs:", pairsError);
        return;
      }

      const updatedPairsData = pairsData.map((pair: Pair) => ({
        ...pair,
        tempId: pair.id,
      }));

      setPairs(updatedPairsData);
      setLoadedPairs(updatedPairsData);
      setHasMore(pairsData.length === LIMIT);
      setOffset(LIMIT);

      const { data: tagsData, error: tagsError } = await fetchTagsNewestFirst(user.id);

      if (tagsError) {
        console.error("Error fetching user tags:", tagsError);
        return;
      }

      const updatedTagsData = tagsData.map((tag: Tag) => ({
        ...tag,
        tempId: tag.id,
      }));

      setTags(updatedTagsData as (Tag & { tempId?: string })[]);

      setFetchError(false);
    } catch (error) {
      console.error("Unexpected error:", error);
    }
    setDataLoaded(true);
    setTagsLoading(false);
  }, [user]);

  useEffect(() => {
    if (user && !dataLoaded) {
      fetchAndUpdateData();
    }
  }, [user, dataLoaded, fetchAndUpdateData]);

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

    const pairsToDelete = pairs.filter((pair) => selectedPairs.includes(pair.id));

    const tempPairs = pairsToDelete.filter(
      (pair) => pair.id.startsWith("temp-") && (!pair.tempId || pair.tempId === pair.id),
    );
    const dbPairs = pairsToDelete.filter(
      (pair) => !pair.id.startsWith("temp-") || (pair.tempId && !pair.tempId.startsWith("temp-")),
    );

    setPairs((prevPairs) => prevPairs.filter((pair) => !selectedPairs.includes(pair.id)));
    setTotalCount(totalCount - pairsToDelete.length);

    if (tempPairs.length > 0 && tempPairs.some((p) => p.id === editedPair?.id)) {
      setIsAddingNewPair(false);
      setEditing("");
      setEditedPair(null);
    }

    if (dbPairs.length > 0) {
      const dbIds = dbPairs.map((pair) => (pair.tempId && !pair.tempId.startsWith("temp-") ? pair.tempId : pair.id));

      const { error } = await deletePairs(dbIds);

      if (error) {
        console.error("Error deleting pairs:", error);
        setPairs((prevPairs) => [...prevPairs, ...dbPairs]);
        setTotalCount(totalCount);
      }
    }

    setSelectedPairs([]);
    setMultipleSelection(false);
  }, [selectedPairs, pairs, user, totalCount, editedPair]);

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
      await handleEditSave(editedPair);
    }

    scrollToSearch();

    // eslint-disable-next-line react-hooks/purity -- runs in a click handler, not during render
    const tempId = "temp-" + Date.now();
    const newPair: Pair & { tempId: string } = {
      id: tempId,
      word1: "",
      word2: "",
      tag_ids: [],
      user_id: user.id,
      tempId: tempId,
    };

    setPairs((prevPairs) => [newPair, ...prevPairs]);
    clearAllErrors();
    setPairTagsOpened(tempId);
    setEditing(tempId);
    setEditedPair(newPair);
    setConfirmDelete("");
    setTotalCount(totalCount + 1);
    setIsAddingNewPair(true);
  };

  const handleEditSave = useCallback(
    async (pairToSave: Pair & { tempId?: string }) => {
      if (!user) return;

      const trimmedWord1 = pairToSave.word1.trim();
      const trimmedWord2 = pairToSave.word2.trim();

      if (trimmedWord1 === "" || trimmedWord2 === "") {
        setErrors({
          [pairToSave.id]: {
            word1: trimmedWord1 === "" ? "Word 1 cannot be empty" : undefined,
            word2: trimmedWord2 === "" ? "Word 2 cannot be empty" : undefined,
          },
        });
        return;
      }

      const { id, tempId, ...pairDataToSave } = pairToSave;
      const updatedPair = {
        ...pairDataToSave,
        word1: trimmedWord1,
        word2: trimmedWord2,
      };

      if (id.startsWith("temp-") && tempId?.startsWith("temp-")) {
        const { data, error } = await insertPair(updatedPair);

        if (error) {
          console.error("Error adding new pair:", error);
          setErrors({ [id]: { general: "Failed to add new pair. Please try again." } });
        } else if (data && data[0]) {
          setPairs((prevPairs) =>
            prevPairs.map((pair) => (pair.id === id ? { ...data[0], id: id, tempId: data[0].id } : pair)),
          );
          clearAllErrors();

          scrollToSearch();
        }
      } else {
        const { error } = await updatePair(tempId || id, updatedPair);

        if (error) {
          console.error("Error updating pair:", error);
          setErrors({ [id]: { general: "Failed to update pair. Please try again." } });
        } else {
          setPairs((prevPairs) =>
            prevPairs.map((pair) => (pair.id === id ? { ...updatedPair, id, tempId: tempId || id } : pair)),
          );
          clearAllErrors();
        }
      }

      setPairTagsOpened("");
      setEditing("");
      setEditedPair(null);
      setIsAddingNewPair(false);
    },
    [user, clearAllErrors, scrollToSearch],
  );

  const handleEditConfirm = useCallback(() => {
    if (!user || !editedPair) return;

    handleEditSave(editedPair);
  }, [user, editedPair, handleEditSave]);

  const handleEditStart = useCallback(
    (pair: Pair & { tempId?: string }) => {
      if (editing && editedPair) {
        if (editedPair.id.startsWith("temp-") && editedPair.tempId?.startsWith("temp-")) {
          setPairs((prevPairs) => prevPairs.filter((p) => p.id !== editedPair.id));
          setTotalCount(totalCount - 1);
          setIsAddingNewPair(false);
          setEditing(pair.id);
          setEditedPair({ ...pair, tag_ids: [...pair.tag_ids] });
          setPairTagsOpened((prev) => (prev !== pair.id ? pair.id : prev));
          setConfirmDelete("");
          clearAllErrors();
        } else {
          handleEditSave(editedPair).then(() => {
            setEditing(pair.id);
            setEditedPair({ ...pair, tag_ids: [...pair.tag_ids] });
            setPairTagsOpened((prev) => (prev !== pair.id ? pair.id : prev));
            setConfirmDelete("");
            clearAllErrors();
          });
        }
      } else {
        setEditing(pair.id);
        setEditedPair({ ...pair, tag_ids: [...pair.tag_ids] });
        setPairTagsOpened((prev) => (prev !== pair.id ? pair.id : prev));
        setConfirmDelete("");
        clearAllErrors();
      }
    },
    [editing, editedPair, handleEditSave, clearAllErrors, totalCount],
  );

  const handleEditCancel = useCallback(() => {
    if (editedPair) {
      if (editedPair.id.startsWith("temp-") && editedPair.tempId?.startsWith("temp-")) {
        setPairs((prevPairs) => prevPairs.filter((pair) => pair.id !== editedPair.id));
        setTotalCount(totalCount - 1);
      }
    }
    setEditing("");
    setEditedPair(null);
    setIsAddingNewPair(false);
  }, [editedPair, totalCount]);

  const handleDeleteStart = useCallback(
    (pair: Pair & { tempId?: string }) => {
      if (editing && editedPair) {
        if (editedPair.id.startsWith("temp-") && editedPair.tempId?.startsWith("temp-")) {
          setPairs((prevPairs) => prevPairs.filter((p) => p.id !== editedPair.id));
          setTotalCount(totalCount - 1);
          setIsAddingNewPair(false);
          setEditing("");
          setEditedPair(null);
        } else {
          handleEditSave(editedPair);
        }
      }
      setEditing("");
      clearAllErrors();
      setConfirmDelete(pair.id);
    },
    [editing, editedPair, handleEditSave, clearAllErrors, totalCount],
  );

  const handleConfirmDelete = useCallback(
    async (id: string) => {
      const pairToDelete = pairs.find((pair) => pair.id === id);

      if (!pairToDelete) {
        console.error("Pair not found for deletion");
        return;
      }

      setPairs((prevPairs) => prevPairs.filter((pair) => pair.id !== id));

      setSelectedPairs((prev) => prev.filter((pairId) => pairId !== id));

      if (id.startsWith("temp-") && (!pairToDelete.tempId || pairToDelete.tempId === id)) {
        setIsAddingNewPair(false);
        setConfirmDelete("");
        return;
      }

      const dbId =
        pairToDelete.tempId && !pairToDelete.tempId.startsWith("temp-") ? pairToDelete.tempId : pairToDelete.id;

      const { error } = await deletePair(dbId);

      if (error) {
        console.error("Error deleting pair:", error);
        setErrors({ [id]: { general: "Failed to delete pair. Please try again." } });
        setPairs((prevPairs) => [...prevPairs, pairToDelete]);
      } else {
        setErrors({});
      }
      setTotalCount(totalCount - 1);
      setConfirmDelete("");
    },
    [pairs, totalCount],
  );

  const handleCancelDelete = () => {
    setConfirmDelete("");
  };

  const handleInputChange = (field: keyof Pair, value: string) => {
    if (editedPair) {
      setEditedPair({ ...editedPair, [field]: value });
      setErrors((prev) => ({
        ...prev,
        [editedPair.id]: { ...prev[editedPair.id], [field]: undefined },
      }));
    }
  };

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>, field: "word1" | "word2") => {
      if (editing && editedPair) {
        if (e.key === "Enter" || e.key === "Return") {
          e.preventDefault();

          if (field === "word1") {
            const nextInput = document.getElementById(`word2-${editedPair.id}`);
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
    const tag = tags.find((t) => t.id === tagId || t.tempId === tagId);
    const realTagId = tag?.tempId || tagId;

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
    if (!user || isSearching) return;

    try {
      const { data: pairsData, error: pairsError } = await fetchPairsPage(user.id, offset, offset + LIMIT - 1);

      if (pairsError) {
        console.error("Error fetching more pairs:", pairsError);
        return;
      }

      const updatedPairsData = pairsData.map((pair: Pair) => ({
        ...pair,
        tempId: pair.id,
      }));

      setPairs((prev) => [...prev, ...updatedPairsData]);
      setLoadedPairs((prev) => [...prev, ...updatedPairsData]);
      setHasMore(pairsData.length === LIMIT);
      setOffset((prev) => prev + LIMIT);
    } catch (error) {
      console.error("Error loading more pairs:", error);
    }
  }, [user, offset, isSearching]);

  return {
    pairs,
    setPairs,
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
    offset,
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
