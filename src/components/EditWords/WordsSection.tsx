"use client";
import { memo, RefObject, useEffect, useRef, useState } from "react";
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

import { useListGlide } from "@/hooks/useListGlide";
import { useLibrary } from "@/contexts/LibraryContext";
import { rememberPairCount } from "@/data/pairCount";
import type { EditorState, EditorTag, WordEditorStore } from "@/editor/wordEditorStore";
import { useI18n } from "@/i18n/I18n";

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
  const { t } = useI18n();
  const { status, browse, results, totalCount, query, isSearching, isSelecting, selected, tags } = state;
  const [isAskingToDelete, setIsAskingToDelete] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const isReady = status === "ready";
  const shown = results ?? browse;
  // An empty library says so at once while it loads, rather than after placeholder rows (2026-12-19): both are on the page
  // and the CSS shows one, by the number of pairs at the last visit (the first-paint script's `data-no-pairs`). It's
  // remembered whenever it changes, for Learn and this page.
  const { mode } = useLibrary();
  useEffect(() => {
    if (isReady && mode) rememberPairCount(mode, totalCount);
  }, [isReady, mode, totalCount]);
  const isOff = !isReady || isImporting || query !== "" || store.isAdding;

  // A new card starts with the cursor in its first word.
  useEffect(() => {
    if (!newKey) return;
    document.getElementById(`word1-${newKey}`)?.focus({ preventScroll: true });
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controlsRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  }, [newKey, controlsRef]);


  return (
    <>
      <DropFilter />
      <div ref={controlsRef} className={styles.controls} data-tour='wordsAdd' data-selecting={isSelecting || undefined}>
        <SearchField
          id='search-input'
          placeholder={t("Search pairs by word or tag")}
          value={query}
          onChange={store.search}
          disabled={!isReady || isImporting || isSelecting}
        />
        {/* The two buttons stay in their places: Select becomes Delete, and Add becomes Cancel. */}
        <div className={styles.buttons}>
          <ActionButton
            icon={isSelecting ? <Trash2 size={20} /> : <CheckSquare size={20} />}
            aria-label={isSelecting ? t("Delete {count} selected", { count: selected.length }) : t("Select multiple")}
            disabled={isSelecting ? selected.length === 0 : isOff || browse.length === 0}
            onClick={() => (isSelecting ? setIsAskingToDelete(true) : store.startSelecting())}
          >
            <span className={styles.selectedCount}>{isSelecting ? selected.length : t("Select")}</span>
          </ActionButton>
          <ActionButton
            icon={<Plus size={20} className={styles.plus} data-cross={isSelecting || undefined} />}
            aria-label={isSelecting ? t("Cancel selection") : t("Add word pair")}
            disabled={!isSelecting && isOff}
            data-shortcut='add'
            onClick={() => (isSelecting ? store.stopSelecting() : setNewKey(store.addPair()))}
          >
            {isSelecting ? t("Cancel") : t("Add pair")}
          </ActionButton>
        </div>
      </div>

      {status === "failed" ? (
        <LoadFailed onRetry={store.load} />
      ) : !isReady ? (
        <>
          <div data-if='pairs'>
            <Skeleton kind='pairs' />
          </div>
          <p className={styles.nothing} data-if='no-pairs'>
            {t("No word pairs yet.")}
          </p>
        </>
      ) : shown.length > 0 ? (
        <Cards
          store={store}
          keys={shown}
          query={query}
          firstNumber={results ? null : totalCount}
          isBusy={isSearching}
          tags={tags}
          errors={state.errors}
          confirmingPair={state.confirmingPair}
          isSelecting={isSelecting}
          selected={selected}
          currentKey={currentKey}
          onCreateTag={onCreateTag}
        />
      ) : (
        <p className={styles.nothing} role='status'>
          {state.searchFailed
            ? t("The search didn't work. Please try again.")
            : results
              ? t("No word pairs match your search.")
              : t("No word pairs yet.")}
        </p>
      )}

      {isReady && !query && state.hasMore && (
        <div className={styles.loadMore}>
          <ActionButton icon={null} busy={state.isLoadingMore} onClick={store.loadMore} data-shortcut='more'>
            {t("Load more pairs")}
          </ActionButton>
        </div>
      )}

      <ConfirmDialog
        isOpen={isAskingToDelete}
        title={t("Delete {count} word pairs?", { count: selected.length })}
        confirmText={t("Delete")}
        onCancel={() => setIsAskingToDelete(false)}
        onConfirm={() => {
          setIsAskingToDelete(false);
          void store.deleteSelected();
        }}
      >
        <p>{t("This action cannot be undone. The selected word pairs will be permanently deleted.")}</p>
      </ConfirmDialog>
    </>
  );
}

/** This many cards are drawn at first, and again each time the end of them comes near. A search can find thousands. */
const CARDS_AT_ONCE = 60;

interface CardsProps {
  store: WordEditorStore;
  keys: string[];
  query: string;
  /** The first card's number, counting down; null counts up from 1 (search results). */
  firstNumber: number | null;
  isBusy: boolean;
  tags: EditorTag[];
  errors: EditorState["errors"];
  confirmingPair: string | null;
  isSelecting: boolean;
  selected: string[];
  currentKey: string | null;
  onCreateTag: () => void;
}

/** The list of cards. It doesn't get the pairs themselves: each card reads its own, so typing doesn't draw the list again. */
const Cards = memo(function Cards({
  store,
  keys,
  query,
  firstNumber,
  isBusy,
  tags,
  errors,
  confirmingPair,
  isSelecting,
  selected,
  currentKey,
  onCreateTag,
}: CardsProps) {
  const [drawn, setDrawn] = useState({ query, count: CARDS_AT_ONCE });
  if (drawn.query !== query) setDrawn({ query, count: CARDS_AT_ONCE });
  const endRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  useListGlide(listRef, keys);
  const isCutOff = keys.length > drawn.count;

  useEffect(() => {
    if (!isCutOff) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setDrawn((now) => ({ ...now, count: now.count + CARDS_AT_ONCE })),
      { rootMargin: "1500px" }, // well before it can be seen
    );
    observer.observe(endRef.current!);
    return () => observer.disconnect();
  }, [isCutOff, drawn.count]); // watched anew each time, as it may still be near

  return (
    <>
      <ul ref={listRef} className={styles.list} aria-busy={isBusy || undefined}>
        {/* A card that fades out gives up its place at once, so the ones below glide up meanwhile. */}
        <AnimatePresence initial={false} mode='popLayout'>
          {keys.slice(0, drawn.count).map((key, index) => (
            <PairCard
              key={key}
              store={store}
              pairKey={key}
              number={firstNumber === null ? index + 1 : firstNumber - index}
              tags={tags}
              errors={errors[key]}
              isAskingToDelete={confirmingPair === key}
              isSelecting={isSelecting}
              isSelected={selected.includes(key)}
              isCurrent={key === currentKey}
              onCreateTag={onCreateTag}
            />
          ))}
        </AnimatePresence>
      </ul>
      {isCutOff && <div ref={endRef} />}
    </>
  );
});

export default WordsSection;
