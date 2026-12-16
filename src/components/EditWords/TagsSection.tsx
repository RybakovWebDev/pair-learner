"use client";
import { KeyboardEvent, useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Plus } from "react-feather";

import styles from "./EditWords.module.css";

import ActionButton from "../ActionButton";
import DeleteControl from "./DeleteControl";
import LoadFailed from "./LoadFailed";
import SearchField from "./SearchField";
import Skeleton from "./Skeleton";

import { useAfterPress } from "@/hooks/useAfterPress";
import type { EditorState, EditorTag, WordEditorStore } from "@/editor/wordEditorStore";

/** With more tags than this, they can be searched. */
const SEARCH_FROM = 10;

interface TagsSectionProps {
  store: WordEditorStore;
  state: EditorState;
  /** The new tag whose name gets the cursor. */
  focusKey: string | null;
  onFocusKeyChange: (key: string) => void;
}

function TagsSection({ store, state, focusKey, onFocusKeyChange }: TagsSectionProps) {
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
  const shown = tags.map((tag, i) => ({ tag, number: tags.length - i })).filter(({ tag }) => isShown(tag));

  return (
    <>
      <div className={styles.controls}>
        {hasSearch && <SearchField placeholder='Search tags' value={query} onChange={setQuery} />}
        <ActionButton
          icon={<Plus size={20} />}
          disabled={!isReady || store.isAddingTag}
          onClick={() => {
            setQuery("");
            onFocusKeyChange(store.addTag());
          }}
        >
          Add tag
        </ActionButton>
      </div>

      {status === "failed" ? (
        <LoadFailed onRetry={store.load} />
      ) : !isReady ? (
        <Skeleton kind='tags' />
      ) : shown.length > 0 ? (
        <ul className={styles.list}>
          <AnimatePresence initial={false}>
            {shown.map(({ tag, number }) => (
              <TagCard
                key={tag.key}
                store={store}
                tag={tag}
                number={number}
                error={state.tagErrors[tag.key]}
                isAskingToDelete={state.confirmingTag === tag.key}
              />
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <p className={styles.nothing} role='status'>
          {text ? "No tags match your search." : "No tags added yet."}
        </p>
      )}
    </>
  );
}

interface TagCardProps {
  store: WordEditorStore;
  tag: EditorTag;
  number: number;
  error?: { text: string; canRetry?: boolean };
  isAskingToDelete: boolean;
}

function TagCard({ store, tag, number, error, isAskingToDelete }: TagCardProps) {
  const afterPress = useAfterPress();
  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || (e.key !== "Enter" && e.key !== "Escape")) return;
    e.preventDefault();
    // A new tag that's still without a name goes away.
    if (e.key === "Escape" || (!tag.name.trim() && tag.committed === null)) store.cancelTag(tag.key);
    e.currentTarget.blur();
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
    >
      <div className={styles.fields}>
        <input
          id={`tag-${tag.key}`}
          className={styles.field}
          aria-label='Tag name'
          aria-invalid={error ? true : undefined}
          placeholder='Tag names must be unique'
          maxLength={15}
          autoComplete='off'
          enterKeyHint='done'
          value={tag.name}
          onFocus={store.enterTag}
          onBlur={() => afterPress(() => store.leaveTag(tag.key))}
          onChange={(e) => store.typeTag(tag.key, e.target.value)}
          onKeyDown={handleKeyDown}
        />
        {error && (
          <div className={styles.saveError} data-inside role='alert'>
            <p className={styles.error}>{error.text}</p>
            {error.canRetry && (
              <button type='button' onClick={() => store.leaveTag(tag.key)}>
                Try again
              </button>
            )}
          </div>
        )}
      </div>
      <div className={styles.footer}>
        <DeleteControl
          isAsking={isAskingToDelete}
          onAsk={() => store.askToDeleteTag(tag.key)}
          onConfirm={() => store.deleteTag(tag.key)}
          onCancel={store.cancelDelete}
        />
        <span className={styles.number}>{number}</span>
      </div>
    </m.li>
  );
}

export default TagsSection;
