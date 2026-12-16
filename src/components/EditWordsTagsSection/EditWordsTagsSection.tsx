"use client";
import React, { useRef, useState, useCallback, useEffect } from "react";
import { AnimatePresence, m } from "framer-motion";

import styles from "./EditWordsTagsSection.module.css";

import { Plus } from "react-feather";
import EditWordsPairControls from "../EditWordsPairControls";
import Spinner from "../Spinner";

import type { EditorPair, EditorTag } from "@/hooks/useWordEditor";
import { isAccountFull } from "@/data/limits";
import { removeTagFromAllPairs } from "@/data/pairs";
import { deleteTag, insertTag, renameTag } from "@/data/tags";

interface EditWordsTagsSectionProps {
  user: any;
  tags: EditorTag[];
  setTags: React.Dispatch<React.SetStateAction<EditorTag[]>>;
  /** Applies a change to the editor's pairs (on screen and in the browse list). */
  updatePairs: (update: (prev: EditorPair[]) => EditorPair[]) => void;
  tagsLoading: boolean;
}

const EditWordsTagsSection: React.FC<EditWordsTagsSectionProps> = ({
  user,
  tags,
  setTags,
  updatePairs,
  tagsLoading,
}) => {
  const [newTag, setNewTag] = useState<EditorTag | null>(null);
  const [shakeEditButtonTag, setShakeEditButtonTag] = useState<string | null>(null);
  const [editingTag, setEditingTag] = useState<string | null>(null);
  const [confirmDeleteTag, setConfirmDeleteTag] = useState("");
  const [editedTag, setEditedTag] = useState<EditorTag | null>(null);
  const [errors, setErrors] = useState<{ [key: string]: { general?: string } }>({});
  const [isAnimationReady, setIsAnimationReady] = useState(false);
  // New tags being added or already added: a second Enter or click on Confirm must not add the tag again.
  const addedTags = useRef(new Set<string>());

  useEffect(() => {
    if (tagsLoading) {
      setIsAnimationReady(false);
    } else {
      const timer = setTimeout(() => {
        setIsAnimationReady(true);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [tagsLoading]);

  const clearAllErrors = useCallback(() => {
    setErrors({});
  }, []);

  const handleAddTag = useCallback(() => {
    if (!user || newTag) return;

    const tempTag: EditorTag = {
      key: "temp-" + Date.now(),
      id: null,
      name: "",
      user_id: user.id,
    };

    setTags((prevTags) => [tempTag, ...prevTags]);
    setNewTag(tempTag);
    setEditingTag(tempTag.key);
    setEditedTag(tempTag);
  }, [user, newTag, setTags]);

  const handleEditTagCancel = useCallback(() => {
    if (newTag) {
      setTags((prevTags) => prevTags.filter((tag) => tag.key !== newTag.key));
    }
    setEditingTag(null);
    setEditedTag(null);
    setNewTag(null);
  }, [newTag, setTags]);

  const handleEditTagStart = useCallback(
    (tag: EditorTag) => {
      if (newTag && tag.key !== newTag.key) {
        handleEditTagCancel();
      }
      setConfirmDeleteTag("");
      clearAllErrors();
      if (editingTag !== tag.key) {
        setEditingTag(tag.key);
        setEditedTag({ ...tag });
      }
    },
    [newTag, editingTag, clearAllErrors, handleEditTagCancel]
  );

  const handleEditTagConfirm = useCallback(async () => {
    if (!user || !editedTag) return;

    // Names are saved trimmed, and compared trimmed and ignoring case, so "Verbs " can't sit next to "Verbs".
    const name = editedTag.name.trim();
    if (name === "") {
      setErrors({ [editedTag.key]: { general: "Tag name cannot be empty." } });
      return;
    }

    const existingTag = tags.find(
      (tag) => tag.name.trim().toLowerCase() === name.toLowerCase() && tag.key !== editedTag.key
    );
    if (existingTag) {
      setErrors({ [editedTag.key]: { general: "A tag with this name already exists." } });
      return;
    }

    if (editedTag.id === null) {
      if (addedTags.current.has(editedTag.key)) return;
      addedTags.current.add(editedTag.key);
      const { data, error } = await insertTag(user.id, name);

      if (error) {
        console.error("Error adding new tag:", error);
        setErrors({
          [editedTag.key]: {
            general: isAccountFull(error)
              ? "You can't add more tags. The limit is 200."
              : "Failed to add new tag. Please try again.",
          },
        });
        addedTags.current.delete(editedTag.key);
        return; // still open, with the name that was typed
      } else if (data) {
        setTags((prevTags) =>
          // The saved row has its database id; the tag keeps its key.
          prevTags.map((tag) => (tag.key === editedTag.key ? { ...data[0], key: editedTag.key } : tag))
        );
        clearAllErrors();
      }
    } else {
      const { error } = await renameTag(editedTag.id, name);

      if (error) {
        console.error("Error updating tag:", error);
        setErrors({ [editedTag.key]: { general: "Failed to update tag. Please try again." } });
        return;
      }
      setTags((prevTags) => prevTags.map((tag) => (tag.key === editedTag.key ? { ...editedTag, name } : tag)));
      clearAllErrors();
    }

    setEditingTag(null);
    setEditedTag(null);
    setNewTag(null);
  }, [user, editedTag, tags, clearAllErrors, setTags]);

  const handleTagDelete = useCallback(
    (tag: EditorTag) => {
      if (newTag) {
        handleEditTagCancel();
      }
      setEditingTag(null);
      clearAllErrors();
      setConfirmDeleteTag(tag.key);
    },
    [newTag, handleEditTagCancel, clearAllErrors]
  );

  const handleConfirmDeleteTag = useCallback(
    async (key: string) => {
      const tagToDelete = tags.find((tag) => tag.key === key);

      if (!tagToDelete) {
        console.error("Tag not found for deletion");
        return;
      }

      setTags((prevTags) => prevTags.filter((tag) => tag.key !== key));
      setNewTag(null);

      // An unsaved tag (left behind by switching sections while adding it) isn't in the database.
      const realId = tagToDelete.id;
      if (realId === null) return;

      setTimeout(async () => {
        const { error } = await deleteTag(realId);

        if (error) {
          console.error("Error deleting tag:", error);
          setErrors({ [key]: { general: "Failed to delete tag. Please try again." } });
          setTags((prevTags) => [...prevTags, tagToDelete]);
        } else {
          updatePairs((prevPairs) =>
            prevPairs.map((pair) => ({
              ...pair,
              tag_ids: Array.isArray(pair.tag_ids) ? pair.tag_ids.filter((tagId) => tagId !== realId) : [],
            })),
          );

          removeTagFromAllPairs(user.id, realId).catch((updateError) => {
            console.error("Error updating pairs after tag deletion:", updateError);
          });

          setErrors({});
        }
      }, 300);
    },
    [tags, setTags, updatePairs, user]
  );

  const handleCancelDeleteTag = useCallback(() => {
    setConfirmDeleteTag("");
  }, []);

  const handleInputChangeTag = useCallback(
    (field: keyof EditorTag, value: string) => {
      if (editedTag) {
        setEditedTag({ ...editedTag, [field]: value });
        setErrors((prev) => ({
          ...prev,
          [editedTag.key]: { ...prev[editedTag.key], [field]: undefined },
        }));
      }
    },
    [editedTag]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (e.key === "Enter" && editingTag && editedTag) {
        e.preventDefault();
        handleEditTagConfirm();
      } else if (e.key === "Escape") {
        e.preventDefault();
        handleEditTagCancel();
      }
    },
    [editingTag, editedTag, handleEditTagConfirm, handleEditTagCancel]
  );

  const handleDisabledTagInputClick = useCallback(
    (e: React.MouseEvent, tagId: string) => {
      e.stopPropagation();
      if (editingTag !== tagId) {
        setShakeEditButtonTag(tagId);
        setTimeout(() => setShakeEditButtonTag(null), 500);
      }
    },
    [editingTag]
  );

  return (
    <div className={styles.tagsWrapper}>
      <div className={styles.tagsLabelWrapper}>
        <p>Edit tags</p>
      </div>
      <div className={styles.tagAddWrapper}>
        <m.button
          className={styles.addTagButton}
          initial={{ backgroundColor: "var(--color-background)", opacity: 1 }}
          animate={{ opacity: !!newTag ? 0.3 : 1 }}
          whileTap={user && !newTag ? { backgroundColor: "var(--color-background-highlight)" } : {}}
          onClick={handleAddTag}
          disabled={!user || tagsLoading || !!newTag}
        >
          <p>Add tag</p>
          <Plus size={25} />
        </m.button>
      </div>
      {tagsLoading || !isAnimationReady ? (
        <Spinner margin='4rem calc(50% - 2rem)' />
      ) : (
        <AnimatePresence mode='popLayout'>
          {tags.length === 0 ? (
            <m.div
              key={"notagsyet"}
              className={styles.noTagsWrapper}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <p>No tags added yet.</p>
            </m.div>
          ) : (
            <m.ul layout key={"tagsulkey"} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <AnimatePresence>
                {tags.map((t) => (
                  <m.li
                    layout
                    key={t.key}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0, height: 0 }}
                  >
                    <div className={styles.tagItemInnerWrapper}>
                      <m.div
                        initial={{ opacity: 0.5 }}
                        animate={{ opacity: editingTag === t.key ? 1 : 0.5 }}
                        onClick={(e) => editingTag !== t.key && handleDisabledTagInputClick(e, t.key)}
                      >
                        <input
                          required
                          maxLength={15}
                          disabled={editingTag !== t.key}
                          value={editingTag === t.key ? editedTag?.name : t.name}
                          onChange={(e) => handleInputChangeTag("name", e.target.value)}
                          onKeyDown={handleKeyDown}
                          style={{ pointerEvents: editingTag !== t.key ? "none" : "auto" }}
                          autoFocus={t.key === newTag?.key}
                          placeholder='Tag names must be unique'
                        />
                        {errors[t.key]?.general && <p className={styles.errorMessage}>{errors[t.key].general}</p>}
                      </m.div>
                      <div className={styles.tagControlsWrapper}>
                        <EditWordsPairControls
                          wrapperMargins='0 0 0.5rem 0'
                          isEditing={editingTag === t.key}
                          confirmDelete={confirmDeleteTag === t.key}
                          onEditStart={() => handleEditTagStart(t)}
                          onEditConfirm={handleEditTagConfirm}
                          onEditCancel={handleEditTagCancel}
                          onDeleteStart={() => handleTagDelete(t)}
                          onDeleteConfirm={() => handleConfirmDeleteTag(t.key)}
                          onDeleteCancel={handleCancelDeleteTag}
                          shakeEditButton={shakeEditButtonTag === t.key}
                          centerIcons={false}
                        />
                      </div>
                    </div>
                  </m.li>
                ))}
              </AnimatePresence>
            </m.ul>
          )}
        </AnimatePresence>
      )}
    </div>
  );
};

export default EditWordsTagsSection;
