"use client";
import { FocusEvent, KeyboardEvent, memo, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Check, Tag } from "react-feather";

import styles from "./EditWords.module.css";

import TickMenu from "../TickMenu";
import DeleteControl from "./DeleteControl";

import { useAfterPress } from "@/hooks/useAfterPress";
import type { EditorPair, EditorTag, PairErrors, WordEditorStore } from "@/editor/wordEditorStore";

interface PairCardProps {
  store: WordEditorStore;
  pair: EditorPair;
  /** The number shown on the card. */
  number: number;
  tags: EditorTag[];
  errors?: PairErrors;
  isAskingToDelete: boolean;
  isSelecting: boolean;
  isSelected: boolean;
  onCreateTag: () => void;
}

/** One word pair: two fields, its tags, and the Delete button with the pair's number. Words are saved when the focus
 * leaves the card, a tag as soon as it's ticked. */
function PairCard({
  store,
  pair,
  number,
  tags,
  errors,
  isAskingToDelete,
  isSelecting,
  isSelected,
  onCreateTag,
}: PairCardProps) {
  const { key } = pair;
  const afterPress = useAfterPress();
  const wordsRef = useRef<HTMLDivElement>(null);
  const [isChoosingTags, setIsChoosingTags] = useState(false);
  const savedTags = tags.filter((tag) => tag.id !== null);
  const chosen = savedTags.filter((tag) => pair.tag_ids.includes(tag.id!));

  const handleBlur = (e: FocusEvent) => {
    if (!wordsRef.current?.contains(e.relatedTarget)) afterPress(() => store.leavePair(key));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, isFirst: boolean) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter") {
      e.preventDefault();
      if (isFirst) {
        wordsRef.current?.querySelectorAll("input")[1].focus();
      } else {
        store.discardIfEmpty(key);
        e.currentTarget.blur();
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      store.cancelPair(key);
      e.currentTarget.blur();
    }
  };

  return (
    <m.li
      layout='position'
      layoutDependency={number}
      className={styles.card}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2 }}
      data-selected={(isSelecting && isSelected) || undefined}
    >
      <div inert={isSelecting}>
        <div ref={wordsRef} className={styles.fields} onFocus={() => store.enterPair(key)} onBlur={handleBlur}>
          {(["word1", "word2"] as const).map((field, i) => (
            <input
              key={field}
              id={`${field}-${key}`}
              className={styles.field}
              aria-label={`Word ${i + 1}`}
              aria-invalid={errors?.[field] ? true : undefined}
              placeholder={`Word ${i + 1}`}
              maxLength={35}
              autoCapitalize='none'
              autoComplete='off'
              enterKeyHint={i === 0 ? "next" : "done"}
              value={pair[field]}
              onChange={(e) => store.typeWord(key, field, e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, i === 0)}
            />
          ))}
          {errors?.word1 && <p className={styles.error}>{errors.word1}</p>}
          {errors?.word2 && <p className={styles.error}>{errors.word2}</p>}
        </div>

        <div className={styles.tagsRow}>
          <TickMenu
            label={`Tags: ${chosen.map((tag) => tag.name).join(", ") || "none"}`}
            content={
              <div className={styles.tags}>
                <Tag size={18} aria-hidden='true' />
                {chosen.length > 2 && <span className={styles.tagCount}>{chosen.length}</span>}
                {chosen.length === 0 && <span className={styles.noTags}>No tags</span>}
                <div className={styles.pills} data-empty={chosen.length === 0 || undefined}>
                  <AnimatePresence initial={false}>
                    {chosen.map((tag) => (
                      <m.span
                        key={tag.key}
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1, transition: { type: "spring", duration: 0.19, bounce: 0.3 } }}
                        exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.16 } }}
                      >
                        {tag.name}
                      </m.span>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            }
            items={savedTags.map((tag) => ({ id: tag.id!, name: tag.name, isOn: pair.tag_ids.includes(tag.id!) }))}
            isOpen={isChoosingTags}
            onOpenChange={setIsChoosingTags}
            onToggle={(tagId) => store.toggleTag(key, tagId)}
            empty={
              <div className={styles.noTagsYet}>
                <p>You have no tags yet.</p>
                <button type='button' onClick={onCreateTag}>
                  Create a tag
                </button>
              </div>
            }
          />
        </div>

        {errors?.general && (
          <div className={styles.saveError} role='alert'>
            <p className={styles.error}>{errors.general}</p>
            {errors.canRetry && (
              <button type='button' onClick={() => store.retryPair(key)}>
                Try again
              </button>
            )}
          </div>
        )}

        <div className={styles.footer}>
          {isSelecting ? (
            <span className={styles.mark} data-on={isSelected || undefined}>
              <span>{isSelected && <Check size={16} strokeWidth={3} />}</span>
            </span>
          ) : (
            <DeleteControl
              isAsking={isAskingToDelete}
              onAsk={() => store.askToDeletePair(key)}
              onConfirm={() => store.deletePair(key)}
              onCancel={store.cancelDelete}
            />
          )}
          <span className={styles.number}>{number}</span>
        </div>
      </div>

      {/* While selecting, the whole card is one button. */}
      {isSelecting && (
        <button
          type='button'
          className={styles.selectCard}
          aria-pressed={isSelected}
          aria-label={`Select ${pair.word1}, ${pair.word2}`}
          onClick={() => store.toggleSelected(key)}
        />
      )}
    </m.li>
  );
}

export default memo(PairCard);
