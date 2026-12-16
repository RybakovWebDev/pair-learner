"use client";
import { RefObject, useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { CheckSquare, Plus, Trash2 } from "react-feather";

import styles from "./EditWords.module.css";

import ActionButton from "../ActionButton";
import ConfirmDialog from "../ConfirmDialog";
import { DropFilter } from "./DeleteControl";
import LoadFailed from "./LoadFailed";
import PairCard from "./PairCard";
import SearchField from "./SearchField";
import Skeleton from "./Skeleton";

import type { EditorState, WordEditorStore } from "@/editor/wordEditorStore";

interface WordsSectionProps {
  store: WordEditorStore;
  state: EditorState;
  isImporting: boolean;
  controlsRef: RefObject<HTMLDivElement | null>;
  onCreateTag: () => void;
  /** The card highlighted with the keyboard. */
  currentKey: string | null;
}

function WordsSection({ store, state, isImporting, controlsRef, onCreateTag, currentKey }: WordsSectionProps) {
  const { status, pairsByKey, browse, results, totalCount, query, isSearching, isSelecting, selected, tags } = state;
  const [isAskingToDelete, setIsAskingToDelete] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const isReady = status === "ready";
  const shown = results ?? browse;
  const isOff = !isReady || isImporting || query !== "" || store.isAdding;

  // A new card starts with the cursor in its first word.
  useEffect(() => {
    if (!newKey) return;
    document.getElementById(`word1-${newKey}`)?.focus({ preventScroll: true });
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controlsRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }, [newKey, controlsRef]);

  const count = `${selected.length} word ${selected.length === 1 ? "pair" : "pairs"}`;

  return (
    <>
      <DropFilter />
      <div ref={controlsRef} className={styles.controls} data-selecting={isSelecting || undefined}>
        <SearchField
          id='search-input'
          placeholder='Search pairs by word or tag'
          value={query}
          onChange={store.search}
          disabled={!isReady || isImporting || isSelecting}
        />
        {/* The two buttons stay in their places: Select becomes Delete, and Add becomes Cancel. */}
        <div className={styles.buttons}>
          <ActionButton
            icon={isSelecting ? <Trash2 size={20} /> : <CheckSquare size={20} />}
            aria-label={isSelecting ? `Delete ${selected.length} selected` : "Select multiple"}
            disabled={isSelecting ? selected.length === 0 : isOff || browse.length === 0}
            onClick={() => (isSelecting ? setIsAskingToDelete(true) : store.startSelecting())}
          >
            <span className={styles.selectedCount}>{isSelecting ? selected.length : "Select"}</span>
          </ActionButton>
          <ActionButton
            icon={<Plus size={20} className={styles.plus} data-cross={isSelecting || undefined} />}
            aria-label={isSelecting ? "Cancel selection" : "Add word pair"}
            disabled={!isSelecting && isOff}
            data-shortcut='add'
            onClick={() => (isSelecting ? store.stopSelecting() : setNewKey(store.addPair()))}
          >
            {isSelecting ? "Cancel" : "Add pair"}
          </ActionButton>
        </div>
      </div>

      {status === "failed" ? (
        <LoadFailed onRetry={store.load} />
      ) : !isReady ? (
        <Skeleton kind='pairs' />
      ) : shown.length > 0 ? (
        <ul className={styles.list} aria-busy={isSearching || undefined}>
          <AnimatePresence initial={false}>
            {shown.map((key, index) => (
              <PairCard
                key={key}
                store={store}
                pair={pairsByKey[key]}
                number={results ? index + 1 : totalCount - index}
                tags={tags}
                errors={state.errors[key]}
                isAskingToDelete={state.confirmingPair === key}
                isSelecting={isSelecting}
                isSelected={selected.includes(key)}
                isCurrent={key === currentKey}
                onCreateTag={onCreateTag}
              />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className={styles.nothing} role='status'>
          {state.searchFailed
            ? "The search didn't work. Please try again."
            : results
              ? "No word pairs match your search."
              : "No word pairs yet."}
        </p>
      )}

      {isReady && !query && state.hasMore && (
        <div className={styles.loadMore}>
          <ActionButton icon={null} busy={state.isLoadingMore} onClick={store.loadMore} data-shortcut='more'>
            Load more pairs
          </ActionButton>
        </div>
      )}

      <ConfirmDialog
        isOpen={isAskingToDelete}
        title={`Delete ${count}?`}
        confirmText='Delete'
        onCancel={() => setIsAskingToDelete(false)}
        onConfirm={() => {
          setIsAskingToDelete(false);
          void store.deleteSelected();
        }}
      >
        <p>This action cannot be undone. The selected word pairs will be permanently deleted.</p>
      </ConfirmDialog>
    </>
  );
}

export default WordsSection;
