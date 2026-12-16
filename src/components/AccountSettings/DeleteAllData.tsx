"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import type { User } from "@supabase/supabase-js";

import styles from "./AccountSettings.module.css";

import { X, Trash2, AlertTriangle } from "react-feather";
import { clearTagsFromAllPairs, deleteAllPairs } from "@/data/pairs";
import { deleteAllTags } from "@/data/tags";

/** State for "Delete all data" on the account page: which confirmation is open, progress, and the result message. */
export function useDeleteAllData(user: User | null) {
  const [showDeleteAllModal, setShowDeleteAllModal] = useState<"pairs" | "categories" | null>(null);
  const [isDeletingAll, setIsDeletingAll] = useState(false);
  const [deleteAllError, setDeleteAllError] = useState<string | null>(null);
  const [deleteAllSuccess, setDeleteAllSuccess] = useState<string | null>(null);
  const deleteAllSuccessTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (deleteAllSuccessTimerRef.current) {
        clearTimeout(deleteAllSuccessTimerRef.current);
      }
    };
  }, []);

  const handleDeleteAllClick = (type: "pairs" | "categories") => {
    setDeleteAllError(null);
    setDeleteAllSuccess(null);
    setShowDeleteAllModal(type);
  };

  const handleCancelDeleteAll = () => {
    setShowDeleteAllModal(null);
  };

  const handleConfirmDeleteAll = async () => {
    if (!user || !showDeleteAllModal) return;

    setIsDeletingAll(true);
    setDeleteAllError(null);
    setDeleteAllSuccess(null);

    const label = showDeleteAllModal === "pairs" ? "word pairs" : "tags";

    try {
      if (showDeleteAllModal === "pairs") {
        const { error } = await deleteAllPairs(user.id);
        if (error) throw error;
      } else {
        // The pairs first: if deleting the tags then fails, they're still there to try again. The other way round, the
        // pairs would keep the ids of tags that no longer exist.
        const { error: pairsError } = await clearTagsFromAllPairs(user.id);
        if (pairsError) throw pairsError;
        const { error } = await deleteAllTags(user.id);
        if (error) throw error;
      }

      setDeleteAllSuccess(`All ${label} have been deleted.`);
      deleteAllSuccessTimerRef.current = setTimeout(() => setDeleteAllSuccess(null), 10000);
      setShowDeleteAllModal(null);
    } catch (error) {
      setDeleteAllError((error as Error).message);
      setShowDeleteAllModal(null);
    } finally {
      setIsDeletingAll(false);
    }
  };

  return { showDeleteAllModal, isDeletingAll, deleteAllError, deleteAllSuccess, handleDeleteAllClick, handleCancelDeleteAll, handleConfirmDeleteAll };
}

export type DeleteAllData = ReturnType<typeof useDeleteAllData>;

/** The "Delete all data" section with its two buttons and the result message. */
export function DeleteAllSection({ isDeletingAll, deleteAllError, deleteAllSuccess, handleDeleteAllClick }: DeleteAllData) {
  return (
    <section className={styles.deleteAllSection}>
      <h2>Delete all data</h2>
      <p>
        Permanently delete all word pairs or tags associated with your account. These actions cannot be undone.
      </p>

      <div className={styles.deleteAllButtonsWrapper}>
        <m.button
          className={styles.deleteAllButton}
          initial={{ backgroundColor: "var(--color-background)" }}
          whileTap={{ backgroundColor: "var(--color-background-highlight)" }}
          onClick={() => handleDeleteAllClick("pairs")}
          disabled={isDeletingAll}
        >
          <Trash2 size={20} />
          Delete all word pairs
        </m.button>

        <m.button
          className={styles.deleteAllButton}
          initial={{ backgroundColor: "var(--color-background)" }}
          whileTap={{ backgroundColor: "var(--color-background-highlight)" }}
          onClick={() => handleDeleteAllClick("categories")}
          disabled={isDeletingAll}
        >
          <Trash2 size={20} />
          Delete all tags
        </m.button>
      </div>

      <div className={styles.deleteAllMessageWrapper} aria-live='polite' aria-atomic='true'>
        {deleteAllError && <p className={styles.deleteAllError}>{deleteAllError}</p>}
        {deleteAllSuccess && <p className={styles.deleteAllSuccess}>{deleteAllSuccess}</p>}
      </div>
    </section>
  );
}

/** The confirmation dialog for deleting all pairs or tags. */
export function DeleteAllModal({ showDeleteAllModal, handleCancelDeleteAll, handleConfirmDeleteAll }: DeleteAllData) {
  return (
    <AnimatePresence>
      {showDeleteAllModal && (
        <>
          <m.div
            className={styles.modalOverlay}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCancelDeleteAll}
          />
          <m.div
            className={styles.modal}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div className={styles.modalContent}>
              <AlertTriangle size={48} />
              <h3>
                Delete all {showDeleteAllModal === "pairs" ? "word pairs" : "tags"}?
              </h3>
              <p>
                This action cannot be undone. All {showDeleteAllModal === "pairs" ? "word pairs" : "tags"}{" "}
                associated with your account will be permanently deleted.
              </p>
              <div className={styles.modalButtons}>
                <m.button
                  className={styles.cancelButton}
                  initial={{ backgroundColor: "var(--color-background)" }}
                  whileTap={{ backgroundColor: "var(--color-background-highlight)" }}
                  onClick={handleCancelDeleteAll}
                >
                  <X size={20} />
                  Cancel
                </m.button>
                <m.button
                  className={styles.deleteButton}
                  initial={{ backgroundColor: "var(--color-background-danger)" }}
                  whileTap={{ backgroundColor: "#b91c1c" }}
                  onClick={handleConfirmDeleteAll}
                >
                  <Trash2 size={20} />
                  Delete all
                </m.button>
              </div>
            </div>
          </m.div>
        </>
      )}
    </AnimatePresence>
  );
}
