"use client";
import { KeyboardEvent, memo, Ref, useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { AlertCircle, Layers, Plus } from "react-feather";

import styles from "./EditWords.module.css";

import ActionButton from "../ActionButton";
import DeleteControl from "./DeleteControl";
import LoadFailed from "./LoadFailed";
import SaveError from "./SaveError";
import SearchField from "./SearchField";
import Skeleton from "./Skeleton";

import { useAfterPress } from "@/hooks/useAfterPress";
import { useLeaveEmpty } from "@/hooks/useLeaveEmpty";
import { useListGlide } from "@/hooks/useListGlide";
import type { EditorState, EditorTag, TagError, WordEditorStore } from "@/editor/wordEditorStore";
import { useI18n } from "@/i18n/I18n";

/** With more tags than this, they can be searched. */
const SEARCH_FROM = 10;

interface TagsSectionProps {
  store: WordEditorStore;
  state: EditorState;
  /** The new tag whose name gets the cursor. */
  focusKey: string | null;
  onFocusKeyChange: (key: string) => void;
  /** The card highlighted with the keyboard. */
  currentKey: string | null;
}

function TagsSection({ store, state, focusKey, onFocusKeyChange, currentKey }: TagsSectionProps) {
  const { t } = useI18n();
  const { status, tags } = state;
  const [query, setQuery] = useState("");
  const isReady = status === "ready";
  const hasSearch = tags.length > SEARCH_FROM;

  useEffect(() => {
    if (focusKey) document.getElementById(`tag-${focusKey}`)?.focus();
  }, [focusKey]);

  const text = hasSearch ? query.trim().toLowerCase() : "";
  // A tag that's being named stays in view whatever the search says.
  const isShown = (tag: EditorTag) =>
    !text || tag.name.toLowerCase().includes(text) || tag.name !== tag.committed;
  const listRef = useRef<HTMLUListElement>(null);
  const shown = tags.map((tag, i) => ({ tag, number: tags.length - i })).filter(({ tag }) => isShown(tag));
  useListGlide(listRef, shown.map(({ tag }) => tag.key).join());

  return (
    <>
      <div className={styles.controls}>
        {hasSearch && <SearchField placeholder={t("Search tags")} value={query} onChange={setQuery} />}
        <div className={styles.addTag}>
          <ActionButton
            icon={<Plus size={20} />}
            disabled={!isReady || store.isAddingTag}
            data-shortcut='add'
            onClick={() => {
              setQuery("");
              onFocusKeyChange(store.addTag());
            }}
          >
            {t("Add tag")}
          </ActionButton>
        </div>
      </div>

      {status === "failed" ? (
        <LoadFailed onRetry={store.load} />
      ) : !isReady ? (
        <Skeleton kind='tags' />
      ) : shown.length > 0 ? (
        <ul ref={listRef} className={styles.list}>
          <AnimatePresence initial={false} mode='popLayout'>
            {shown.map(({ tag, number }) => (
              <TagCard
                key={tag.key}
                store={store}
                tag={tag}
                number={number}
                error={state.tagErrors[tag.key]}
                isAskingToDelete={state.confirmingTag === tag.key}
                isCurrent={tag.key === currentKey}
                uses={tag.id === null ? 0 : state.tagUse && (state.tagUse[tag.id] ?? 0)}
              />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className={styles.nothing} role='status'>
          {text ? t("No tags match your search.") : t("No tags added yet.")}
        </p>
      )}
    </>
  );
}

interface TagCardProps {
  store: WordEditorStore;
  tag: EditorTag;
  number: number;
  error?: TagError;
  isAskingToDelete: boolean;
  isCurrent: boolean;
  /** How many pairs have the tag. Null while that isn't known. */
  uses: number | null;
  ref?: Ref<HTMLLIElement>;
}

const TagCard = memo(function TagCard({ store, tag, number, error, isAskingToDelete, isCurrent, uses, ref }: TagCardProps) {
  const { t } = useI18n();
  const afterPress = useAfterPress();
  useLeaveEmpty(tag.key, tag.committed === null && !tag.name.trim(), () => store.cancelTag(tag.key));
  const isWrongName = Boolean(error?.isName);
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
    e.preventDefault();
    // A new tag that's still without a name goes away.
    if (e.key === "Escape" || (!tag.name.trim() && tag.committed === null)) store.cancelTag(tag.key);
    e.currentTarget.blur();
  };

  return (
    <m.li
      ref={ref}
      className={styles.card}
      data-card={tag.key}
      data-current={isCurrent || undefined}
      tabIndex={-1}
      aria-label={tag.name}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.2 }}
    >
      <div className={styles.fields}>
        <input
          id={`tag-${tag.key}`}
          className={styles.field}
          aria-label={t("Tag name")}
          aria-invalid={error ? true : undefined}
          placeholder={error && !tag.name.trim() ? error.text : t("Tag names must be unique")}
          maxLength={15}
          autoComplete='off'
          enterKeyHint='done'
          value={tag.name}
          onFocus={store.enterTag}
          onBlur={() => afterPress(() => store.leaveTag(tag.key))}
          onChange={(e) => store.typeTag(tag.key, e.target.value)}
          onKeyDown={handleKeyDown}
        />
      </div>
      {/* A wrong name is explained here, where it takes no extra room. */}
      <div className={styles.uses} data-error={isWrongName || undefined} role={isWrongName ? "alert" : undefined}>
        {isWrongName ? <AlertCircle size={16} aria-hidden='true' /> : <Layers size={16} aria-hidden='true' />}
        {/* An empty line of the same height until it's counted. */}
        {isWrongName ? error!.text : uses === null ? "\u00a0" : uses === 0 ? t("Not used by any pairs") : t("Used by {count} pairs", { count: uses })}
      </div>
      <div className={styles.footer}>
        <DeleteControl
          what={[tag.name]}
          isAsking={isAskingToDelete}
          onAsk={() => store.askToDeleteTag(tag.key)}
          onConfirm={() => store.deleteTag(tag.key)}
          onCancel={store.cancelDelete}
        />
        {error && !isWrongName && (
          <SaveError
            text={error.text}
            isRetrying={error.isRetrying}
            onRetry={error.canRetry && !isAskingToDelete ? () => store.leaveTag(tag.key) : undefined}
          />
        )}
        <span className={styles.number}>{number}</span>
      </div>
    </m.li>
  );
});

export default TagsSection;
