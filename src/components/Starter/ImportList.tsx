"use client";
import { ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, Eye, File as FileIcon } from "react-feather";

import styles from "./Starter.module.css";

import ActionButton from "../ActionButton";
import CopyPrompt from "../CopyPrompt";
import { Section, SectionCard, SectionNote, SectionRow } from "../Section";
import Sheet from "../Sheet";

import type { Pair } from "@/constants";
import type { Library } from "@/data/library";
import { readLibraryFile } from "@/data/libraryFile";
import { entriesOf, loadTable, STARTER_LANGUAGES } from "@/data/starter";
import { useI18n } from "@/i18n/I18n";
import { MAX_PAIRS, notesOf, pastedFile, planImport, saveImport, type Picked } from "@/utils/fileUtils";

/** What an import came to, for the page that opened the sheet. */
export interface ImportOutcome {
  text: string;
  isError: boolean;
  /** More than how many were imported: worth reading before the list. */
  hasNotes: boolean;
  insertedPairs: Pair[];
}

interface ImportListProps {
  isOpen: boolean;
  library: Library;
  onClose: () => void;
  onImported: (outcome: ImportOutcome) => void;
}

/** How many pairs of a long list are drawn in the preview. */
const SHOWN = 300;

/** A list of pairs from a file or pasted (the app's "Import a list"): the rules for a file and a button to choose one,
 * or a field to paste into with an example, then a preview of what would be added before anything is saved. */
function ImportList({ isOpen, library, onClose, onImported }: ImportListProps) {
  const { t, lang } = useI18n();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Whether the message is about a chosen file: it then shows under that button, in its card, not under the pasted
   * text (2026-12-20: under the last button it was below the edge of a phone's screen). */
  const [isAboutFile, setIsAboutFile] = useState(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<Picked | null>(null);
  const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);
  const [example, setExample] = useState<string[] | null>(null);

  // Four pairs from the starter table, in the page's language and German (English on a German page), as in the app.
  useEffect(() => {
    let isCurrent = true;
    const known = (STARTER_LANGUAGES as readonly string[]).includes(lang) ? lang : "en";
    loadTable()
      .then((table) => {
        const entries = entriesOf(table, { known, learning: known === "en" ? "de" : "en" });
        if (isCurrent) setExample(entries.slice(0, 4).map((entry) => `${entry.first},${entry.second}`));
      })
      .catch(() => isCurrent && setExample([]));
    return () => {
      isCurrent = false;
    };
  }, [lang]);

  // Into view, once the card has grown for it.
  useEffect(() => {
    if (!error || preview) return;
    const timer = setTimeout(() => errorRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 320);
    return () => clearTimeout(timer);
  }, [error, preview]);

  const read = async (file: File, fromFile = false) => {
    setError(null);
    setIsAboutFile(fromFile);
    setBusy(true);
    // A whole library (from Export library) is restored on the Account page, which keeps its tags and words exactly.
    if (/\.xlsx$/i.test(file.name) && (await readLibraryFile(file)).kind === "library") {
      setError(t("This is a library file. Use Import library on the Account page to restore it with its tags."));
      setBusy(false);
      return;
    }
    const plan = await planImport(file, library);
    setBusy(false);
    if (!plan.ok) return setError(plan.error ?? null);
    if (plan.picked.pairs.length === 0) {
      return setError(t("Nothing new to import: you already have all the pairs in this file."));
    }
    setPreview(plan.picked);
  };

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (file) void read(file, true);
  };

  const save = async () => {
    if (!preview) return;
    setBusy(true);
    const result = await saveImport(preview, library, (saved, total) => setProgress({ saved, total }));
    setProgress(null);
    setBusy(false);
    const insertedPairs = result.insertedPairs ?? [];
    if (!result.success && insertedPairs.length === 0) {
      // Nothing was saved: the list is still here to try again.
      return setError(result.error ?? null);
    }
    onImported(
      result.success
        ? { text: result.successMessage, isError: false, hasNotes: result.hasNotes, insertedPairs }
        : { text: result.error ?? "", isError: true, hasNotes: true, insertedPairs },
    );
    onClose();
  };

  /** The message in its card, which grows for it while the text fades in. Always there, so that it can be announced. */
  const message = (aboutFile: boolean) => {
    const shown = !!error && isAboutFile === aboutFile;
    return (
      <div className={styles.grow} data-open={shown} aria-live='polite' ref={shown ? errorRef : undefined}>
        <div>{shown && <p className={styles.error}>{error}</p>}</div>
      </div>
    );
  };

  const count = preview?.pairs.length ?? 0;
  const footer = preview && (
    <div className={styles.actions}>
      <button type='button' className={styles.second} onClick={() => (setPreview(null), setError(null))}>
        <ArrowLeft size={20} />
        {t("Back")}
      </button>
      <button type='button' className={styles.main} onClick={() => void save()} disabled={busy}>
        <span className={styles.steady}>
          {progress?.saved
            ? t("Importing {saved} of {total}", progress)
            : `${t("Add to my words")} (${count.toLocaleString(lang)})`}
        </span>
      </button>
    </div>
  );

  return (
    <Sheet isOpen={isOpen} title={preview ? t("Preview") : t("Import a list")} busy={busy} footer={footer} onClose={onClose}>
      {preview ? (
        <>
          {(error || notesOf(preview).length > 0) && (
            <SectionCard>
              <SectionRow>
                <div className={styles.notes} aria-live='polite'>
                  {error && <p className={styles.error}>{error}</p>}
                  {notesOf(preview).map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                </div>
              </SectionRow>
            </SectionCard>
          )}
          <SectionCard>
            <ul className={styles.previewList} aria-label={t("Preview")}>
              {preview.pairs.slice(0, SHOWN).map((pair, i) => (
                <li key={i} className={styles.pairLine}>
                  <span>{pair.word1}</span>
                  <span>{pair.word2}</span>
                </li>
              ))}
            </ul>
            {count > SHOWN && (
              <p className={styles.more}>{t("And {count} more.", { count: count - SHOWN })}</p>
            )}
          </SectionCard>
        </>
      ) : (
        <>
          <Section title={t("Import from a file")}>
            <SectionCard>
              <SectionRow>
                <SectionNote>
                  {t(
                    "Choose a two-column CSV or Excel file up to 2 MB, one pair per row. One import adds up to {count} pairs and skips those you already have. Words are shortened at the first comma or after 35 characters.",
                    { count: MAX_PAIRS },
                  )}
                </SectionNote>
                <input
                  ref={fileRef}
                  type='file'
                  accept='.csv,.xlsx,.xls'
                  onChange={chooseFile}
                  hidden
                  aria-label={t("Import word pairs from CSV or Excel file")}
                />
                <ActionButton icon={<FileIcon size={20} />} busy={busy} onClick={() => fileRef.current?.click()}>
                  {t("Choose CSV or Excel")}
                </ActionButton>
                {message(true)}
              </SectionRow>
            </SectionCard>
          </Section>
          <Section title={t("Paste a list")}>
            <SectionCard>
              <SectionRow>
                <SectionNote>{t("Paste two columns separated by a tab or comma, one pair per line.")}</SectionNote>
                <div>
                  <p className={styles.exampleTitle}>{t("Example")}</p>
                  {/* Four lines high from the start, so nothing moves when the words arrive. */}
                  <pre className={styles.example} data-testid='starter-example'>
                    {(example ?? []).join("\n")}
                  </pre>
                </div>
                <textarea
                  id={`${id}-text`}
                  className={styles.paste}
                  aria-label={t("Paste a list")}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={4}
                  autoCapitalize='none'
                  autoCorrect='off'
                  spellCheck={false}
                />
                <ActionButton icon={<Eye size={20} />} disabled={text.trim() === ""} busy={busy} onClick={() => void read(pastedFile(text))}>
                  {t("Preview")}
                </ActionButton>
                {message(false)}
              </SectionRow>
            </SectionCard>
          </Section>
          <Section title={t("No list yet?")}>
            <SectionCard>
              <SectionRow>
                <SectionNote>
                  {t(
                    "An AI assistant can write one for you. Copy this prompt and send it to your assistant. It asks for your languages, topic and level, then answers with a list you can paste above.",
                  )}
                </SectionNote>
                <CopyPrompt />
              </SectionRow>
            </SectionCard>
          </Section>
        </>
      )}
    </Sheet>
  );
}

export default ImportList;
