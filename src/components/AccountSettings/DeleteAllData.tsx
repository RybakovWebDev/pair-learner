"use client";
import { useEffect, useRef, useState } from "react";
import { Trash2 } from "react-feather";

import styles from "./AccountSettings.module.css";

import ActionButton from "../ActionButton";
import ConfirmDialog from "../ConfirmDialog";
import { SectionNote, SectionRow } from "../Section";

import type { Library } from "@/data/library";
import { msg } from "@/i18n/translate";
import { useI18n } from "@/i18n/I18n";

type Kind = "pairs" | "tags";

// Whole sentences: other languages don't build them from "word pairs" and "tags" the way English does.
const KINDS: Record<Kind, { button: string; question: string; explanation: string; done: string; note: string; localNote: string }> = {
  pairs: {
    button: msg("Delete all word pairs"),
    question: msg("Delete all word pairs?"),
    explanation: msg("This action cannot be undone. All your word pairs will be permanently deleted."),
    done: msg("All word pairs have been deleted."),
    note: msg("Deletes all your word pairs for good. Your tags and your account stay."),
    localNote: msg("Deletes all your word pairs for good. Your tags stay."),
  },
  tags: {
    button: msg("Delete all tags"),
    question: msg("Delete all tags?"),
    explanation: msg("This action cannot be undone. All your tags will be permanently deleted."),
    done: msg("All tags have been deleted."),
    note: msg("Deletes all your tags for good. Your word pairs and your account stay."),
    localNote: msg("Deletes all your tags for good. Your word pairs stay."),
  },
};

async function deleteAll(kind: Kind, library: Library) {
  if (kind === "pairs") return library.deleteAllPairs();
  // The pairs first: if deleting the tags then fails, they're still there to try again. The other way round, the pairs
  // would keep the ids of tags that no longer exist.
  const cleared = await library.clearTagsFromAllPairs();
  return cleared.error ? cleared : library.deleteAllTags();
}

/** The "Delete all word pairs" and "Delete all tags" rows, with their confirmation and result. */
function DeleteAllData({ library, onDeleted }: { library: Library; onDeleted?: () => void }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState<Kind | null>(null);
  const [deleting, setDeleting] = useState<Kind | null>(null);
  const [result, setResult] = useState<{ kind: Kind; text: string; isError?: boolean } | null>(null);
  // What there is nothing of. Until that's known, and when finding out fails, the buttons work.
  const [empty, setEmpty] = useState<Record<Kind, boolean>>({ pairs: false, tags: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!library.userId) return;
    let cancelled = false;
    Promise.all([library.countPairs(), library.fetchTags()]).then(([pairs, tags]) => {
      if (!cancelled) setEmpty({ pairs: pairs.count === 0, tags: tags.data?.length === 0 });
    });
    return () => {
      cancelled = true;
      clearTimeout(timer.current);
    };
  }, [library]);

  const confirm = async () => {
    if (!asking) return;
    const kind = asking;
    setAsking(null);
    setDeleting(kind);
    const { error } = await deleteAll(kind, library);
    setDeleting(null);

    if (error) {
      setResult({ kind, text: error.message, isError: true });
      return;
    }
    setResult({ kind, text: t(KINDS[kind].done) });
    setEmpty((prev) => ({ ...prev, [kind]: true }));
    onDeleted?.();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setResult(null), 10000);
  };

  return (
    <>
      {(Object.keys(KINDS) as Kind[]).map((kind) => (
        <SectionRow key={kind}>
          <ActionButton
            danger
            icon={<Trash2 size={20} />}
            busy={deleting === kind}
            disabled={deleting !== null || empty[kind]}
            onClick={() => {
              setResult(null);
              setAsking(kind);
            }}
          >
            {t(KINDS[kind].button)}
          </ActionButton>
          <div aria-live='polite' aria-atomic='true' className={styles.message}>
            {result?.kind === kind && (
              <p className={result.isError ? styles.errorMessage : undefined}>{result.text}</p>
            )}
          </div>
          <SectionNote>{t(library.kind === "local" ? KINDS[kind].localNote : KINDS[kind].note)}</SectionNote>
        </SectionRow>
      ))}

      {(Object.keys(KINDS) as Kind[]).map((kind) => (
        <ConfirmDialog
          key={kind}
          isOpen={asking === kind}
          title={t(KINDS[kind].question)}
          confirmText={t("Delete all")}
          onConfirm={confirm}
          onCancel={() => setAsking(null)}
        >
          <p>{t(KINDS[kind].explanation)}</p>
        </ConfirmDialog>
      ))}
    </>
  );
}

export default DeleteAllData;
