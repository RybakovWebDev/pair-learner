"use client";
import { FocusEvent, KeyboardEvent, memo, Ref, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Check, Tag } from "react-feather";

import styles from "./EditWords.module.css";

import TickMenu from "../TickMenu";
import DeleteControl from "./DeleteControl";
import SaveError from "./SaveError";

import { useAfterPress } from "@/hooks/useAfterPress";
import { useLeaveEmpty } from "@/hooks/useLeaveEmpty";
import type { EditorTag, PairErrors, WordEditorStore } from "@/editor/wordEditorStore";
import { useI18n } from "@/i18n/I18n";

interface PairCardProps {
  store: WordEditorStore;
  pairKey: string;
  /** The number shown on the card. */
  number: number;
  tags: EditorTag[];
  errors?: PairErrors;
  isAskingToDelete: boolean;
  isSelecting: boolean;
  isSelected: boolean;
  /** Highlighted with the keyboard. */
  isCurrent: boolean;
  onCreateTag: () => void;
  ref?: Ref<HTMLLIElement>;
}

/** One word pair: two fields, its tags, and the Delete button with the pair's number. Words are saved when the focus
 * leaves the card, a tag as soon as it's ticked. */
function PairCard({
  store,
  pairKey: key,
  number,
  tags,
  errors,
  isAskingToDelete,
  isSelecting,
  isSelected,
  isCurrent,
  onCreateTag,
  ref,
}: PairCardProps) {
  const { t } = useI18n();
  // The card follows its own pair, so typing in it draws only this one again, and not the list.
  const [readPair] = useState(() => store.pairReader(key));
  const pair = useSyncExternalStore(store.subscribe, readPair, readPair);
  const afterPress = useAfterPress();
  const wordsRef = useRef<HTMLDivElement>(null);
  const [isChoosingTags, setIsChoosingTags] = useState(false);
  useLeaveEmpty(key, !pair.committed && !pair.word1.trim() && !pair.word2.trim(), () => store.discardIfEmpty(key));
  const savedTags = tags.filter((tag) => tag.id !== null);
  const chosen = savedTags.filter((tag) => pair.tag_ids.includes(tag.id!));
  // "No tags" comes only once the last tag has faded out: beside it, it would push it away.
  const [hasPills, setHasPills] = useState(chosen.length > 0);
  if (chosen.length > 0 && !hasPills) setHasPills(true);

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
      ref={ref}
      className={styles.card}
      data-card={key}
      data-current={isCurrent || undefined}
      tabIndex={-1}
      aria-label={`${pair.word1}, ${pair.word2}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2 }}
    >
      <div inert={isSelecting}>
        <div ref={wordsRef} className={styles.fields} onFocus={() => store.enterPair(key)} onBlur={handleBlur}>
          {(["word1", "word2"] as const).map((field, i) => (
            <input
              key={field}
              id={`${field}-${key}`}
              className={styles.field}
              aria-label={t("Word {number}", { number: i + 1 })}
              aria-invalid={errors?.[field] ? true : undefined}
              placeholder={errors?.[field] ?? t("Word {number}", { number: i + 1 })}
              maxLength={35}
              autoCapitalize='none'
              autoComplete='off'
              enterKeyHint={i === 0 ? "next" : "done"}
              value={pair[field]}
              onChange={(e) => store.typeWord(key, field, e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, i === 0)}
            />
          ))}
          {/* Sighted people read it in the empty field itself, where it takes no extra room. */}
          <p role='alert' className={styles.hidden}>
            {[errors?.word1, errors?.word2].filter(Boolean).join(". ")}
          </p>
        </div>

        <div className={styles.tagsRow}>
          <TickMenu
            label={`Tags: ${chosen.map((tag) => tag.name).join(", ") || "none"}`}
            content={
              <div className={styles.tags}>
                <Tag size={18} aria-hidden='true' />
                {chosen.length > 2 && <span className={styles.tagCount}>{chosen.length}</span>}
                {!hasPills && <span className={styles.noTags}>{t("No tags")}</span>}
                <div className={styles.pills} data-empty={!hasPills || undefined}>
                  <AnimatePresence initial={false} onExitComplete={() => setHasPills(false)}>
                    {chosen.map((tag) => (
                      <m.span
                        key={tag.key}
                        initial={{ "--shown": 0 }}
                        animate={{ "--shown": 1, transition: { type: "spring", duration: 0.19, bounce: 0.3 } }}
                        exit={{ "--shown": 0, transition: { duration: 0.16 } }}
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
                <p>{t("You have no tags yet.")}</p>
                <button type='button' onClick={onCreateTag}>
                  {t("Create a tag")}
                </button>
              </div>
            }
          />
        </div>

        <div className={styles.footer}>
          {isSelecting ? (
            <span className={styles.mark} data-on={isSelected || undefined}>
              <span>{isSelected && <Check size={14} strokeWidth={3} />}</span>
            </span>
          ) : (
            <DeleteControl
              what={[pair.word1, pair.word2]}
              isAsking={isAskingToDelete}
              onAsk={() => store.askToDeletePair(key)}
              onConfirm={() => store.deletePair(key)}
              onCancel={store.cancelDelete}
            />
          )}
          {errors?.general && (
            <SaveError
              text={errors.general}
              isRetrying={errors.isRetrying}
              onRetry={errors.canRetry && !isAskingToDelete ? () => store.retryPair(key) : undefined}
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
          aria-label={t("Select {first}, {second}", { first: pair.word1, second: pair.word2 })}
          onClick={() => store.toggleSelected(key)}
        />
      )}
    </m.li>
  );
}

export default memo(PairCard);
