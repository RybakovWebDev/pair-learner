"use client";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import { Download, PlusCircle, RefreshCw, Share, Upload } from "react-feather";

import styles from "./AccountSettings.module.css";

import ActionButton from "../ActionButton";
import ChoiceDialog from "../ChoiceDialog";
import { SectionNote, SectionRow } from "../Section";

import { mayHaveArrived } from "@/data/ids";
import type { Library } from "@/data/library";
import {
  applyPlan,
  emptyLibrary,
  holdsNothingElse,
  planMerge,
  planReplace,
  readLibraryFile,
  readWholeLibrary,
  toContents,
  writeLibraryFile,
  type LibraryContents,
  type RestorePlan,
} from "@/data/libraryFile";
import { useI18n } from "@/i18n/I18n";

type Message = { text: string; isError?: boolean };

/** The whole library in one file and back (the roadmap's "Export library" and "Import library"), the same for an account
 * and for this browser. Importing shows what it would do first, and adds by default: nothing there is lost, and the same
 * file twice adds nothing. Replacing asks once more. */
function LibraryBackup({ library, deletions = 0, onChanged }: { library: Library; deletions?: number; onChanged?: () => void }) {
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exported, setExported] = useState<Message | null>(null);
  const [imported, setImported] = useState<Message | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);
  const [offer, setOffer] = useState<{ contents: LibraryContents; merge: RestorePlan; pairs: number; tags: number } | null>(
    null,
  );
  const [isApplying, setIsApplying] = useState(false);
  // With no pairs and no tags there's nothing to export, and the button is off (as the delete buttons are with nothing to
  // delete). Until that's known, and when finding out fails, it works. Looked up again after an import here and after a
  // "Delete all" beside it (`deletions`).
  const [isEmpty, setIsEmpty] = useState(false);
  const [imports, setImports] = useState(0);
  useEffect(() => {
    if (!library.userId) return;
    let cancelled = false;
    Promise.all([library.countPairs(), library.fetchTags()]).then(([pairs, tags]) => {
      if (!cancelled) setIsEmpty(pairs.count === 0 && tags.data?.length === 0);
    });
    return () => {
      cancelled = true;
    };
  }, [library, deletions, imports]);

  // The spreadsheet library is loaded on the way, so the file is ready at once (Safari opens the share sheet only right
  // after a tap).
  useEffect(() => {
    void import("xlsx");
  }, []);

  /** A file waiting for a tap on "Save or share the file", when the share sheet couldn't open by itself. */
  const [ready, setReady] = useState<File | null>(null);

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file] });
      setReady(null);
    } catch (error) {
      // Closing the sheet is no failure; anything else waits for a tap of its own.
      if ((error as Error).name !== "AbortError") setReady(file);
    }
  };

  const exportLibrary = async () => {
    setIsExporting(true);
    setExported(null);
    setReady(null);
    const whole = await readWholeLibrary(library);
    if (whole.error) {
      console.error("Export:", whole.error);
      setExported({ text: t("Your library couldn't be read. Please try again."), isError: true });
      setIsExporting(false);
      return;
    }
    const bytes = await writeLibraryFile(toContents(whole.pairs, whole.tags));
    const name = `pair-learner-library-${new Date().toISOString().slice(0, 10)}.xlsx`;
    const type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    const file = new File([bytes], name, { type });
    setExported({
      text: t("Exported: {pairs}, {tags}.", {
        pairs: t("{count} word pairs", { count: whole.pairs.length }),
        tags: t("{count} tags", { count: whole.tags.length }),
      }),
    });
    setIsExporting(false);
    // On a phone or tablet the share sheet, which can save to Files; elsewhere a download.
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (isTouch && navigator.canShare?.({ files: [file] })) {
      await share(file);
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const chooseFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    setImported(null);
    setIsReading(true);
    const read = await readLibraryFile(file);
    if (read.kind !== "library") {
      setIsReading(false);
      setImported({
        isError: true,
        text:
          read.kind === "newer"
            ? t("This file is from a newer version of Pair Learner. Reload the page and try again.")
            : read.kind === "unreadable"
              ? t("This file couldn't be read.")
              : t("This isn't a Pair Learner library file. To add a list of words, use Import a list on the Words page."),
      });
      return;
    }
    const whole = await readWholeLibrary(library);
    setIsReading(false);
    if (whole.error) {
      setImported({ text: t("Your library couldn't be read. Please try again."), isError: true });
      return;
    }
    const merge = planMerge(read.contents, { pairs: whole.pairs, tags: whole.tags });
    const addsNothing = !merge.tooMany && merge.newPairs.length + merge.newTags.length + merge.tagChanges.length === 0;
    // Nothing to add, but replacing can still be wanted (an older backup, to be rid of what was added since), so the
    // choice comes up with Replace only. Just the message if the file is too big to replace with, or if the library is
    // the file already: replacing would then only delete everything and write it back.
    const isTheSame = addsNothing && holdsNothingElse({ pairs: whole.pairs, tags: whole.tags }, read.contents);
    if (addsNothing && (isTheSame || planReplace(read.contents).tooMany)) {
      setImported({ text: t("Nothing new to import: you already have all the pairs in this file.") });
      return;
    }
    setOffer({ contents: read.contents, merge, pairs: whole.pairs.length, tags: whole.tags.length });
  };

  const apply = async (key: string) => {
    if (!offer) return;
    setIsApplying(true);
    let plan = offer.merge;
    if (key === "replace") {
      plan = planReplace(offer.contents);
      // An account is emptied in the database, which needs a connection. Without one, say that this was the reason
      // and that everything is still there, without waiting for a request to give up.
      const unreachable = t(
        "Your account couldn't be reached, so nothing was changed. Replacing needs a connection: connect to the internet and try again.",
      );
      const isAccount = library.kind === "cloud";
      if (isAccount && typeof navigator !== "undefined" && navigator.onLine === false) {
        setIsApplying(false);
        setOffer(null);
        setImported({ text: unreachable, isError: true });
        return;
      }
      // If deleting fails without an answer from the database and the pairs are all still there, nothing was changed.
      const emptied = await emptyLibrary(library);
      if (emptied.error) {
        const left = isAccount && mayHaveArrived(emptied.error) ? await library.countPairs() : null;
        setIsApplying(false);
        setOffer(null);
        const nothingChanged = left !== null && left.error === null && left.count === offer.pairs;
        setImported({
          text: nothingChanged ? unreachable : t("Your library couldn't be changed. Please try again."),
          isError: true,
        });
        return;
      }
    }
    setOffer(null);
    const total = plan.newPairs.length;
    const { error, saved } = await applyPlan(library, plan, (s, of) => setProgress({ saved: s, total: of }));
    setProgress(null);
    setIsApplying(false);
    setImports((n) => n + 1);
    onChanged?.();
    if (error) {
      console.error("Import:", error);
      setImported({
        isError: true,
        text:
          saved > 0
            ? t("Only {count} of {total} pairs were imported. Import the file again to add the rest.", { count: saved, total })
            : t("The library couldn't be imported. Please try again."),
      });
      return;
    }
    const notes = [t("Imported: {pairs}.", { pairs: t("{count} word pairs", { count: saved }) })];
    if (plan.invalid) notes.push(t("Rows that can't be imported: {count}.", { count: plan.invalid }));
    setImported({ text: notes.join(" ") });
  };

  const merge = offer?.merge;
  const addsNothing = !!merge && !merge.tooMany && merge.newPairs.length + merge.newTags.length + merge.tagChanges.length === 0;
  const replaceFits = offer ? !planReplace(offer.contents).tooMany : false;
  const pairsAndTags = (pairs: number, tags: number) =>
    `${t("{count} word pairs", { count: pairs })}, ${t("{count} tags", { count: tags })}`;
  const counts = merge && offer
    ? [
        { label: t("In the file"), value: pairsAndTags(offer.contents.pairs.length, offer.contents.tags.length) },
        { label: t("In your library"), value: pairsAndTags(offer.pairs, offer.tags) },
        { label: t("New word pairs"), value: String(merge.newPairs.length) },
        { label: t("Already in your library"), value: String(merge.duplicates) },
        ...(merge.repeated ? [{ label: t("Twice in the file"), value: String(merge.repeated) }] : []),
        ...(merge.tagChanges.length ? [{ label: t("Pairs getting more tags"), value: String(merge.tagChanges.length) }] : []),
        ...(merge.newTags.length ? [{ label: t("New tags"), value: String(merge.newTags.length) }] : []),
        ...(merge.invalid ? [{ label: t("Rows that can't be imported"), value: String(merge.invalid) }] : []),
      ]
    : [];

  return (
    <>
      <SectionRow>
        {ready ? (
          <ActionButton icon={<Share size={20} />} onClick={() => void share(ready)}>
            {t("Save or share the file")}
          </ActionButton>
        ) : (
          <ActionButton icon={<Upload size={20} />} onClick={exportLibrary} busy={isExporting} disabled={isEmpty}>
            {t("Export library")}
          </ActionButton>
        )}
        <div aria-live='polite' className={styles.message}>
          {exported && <p className={exported.isError ? styles.errorMessage : undefined}>{exported.text}</p>}
        </div>
        <SectionNote>
          {t("Saves all your word pairs and tags in one Excel file. It holds your words as plain text, so keep it somewhere safe.")}
        </SectionNote>
      </SectionRow>
      <SectionRow>
        <ActionButton icon={<Download size={20} />} onClick={() => fileRef.current?.click()} busy={isReading || isApplying}>
          {t("Import library")}
        </ActionButton>
        <input ref={fileRef} type='file' accept='.xlsx' hidden onChange={chooseFile} aria-label={t("Import library")} />
        <div aria-live='polite' className={styles.message}>
          {progress && <p>{t("Importing {saved} of {total}", progress)}</p>}
          {!progress && imported && <p className={imported.isError ? styles.errorMessage : undefined}>{imported.text}</p>}
        </div>
        <SectionNote>
          {t("Restores a file you saved with Export library, here or in the app. It adds what's new and keeps what you have.")}
        </SectionNote>
      </SectionRow>
      <ChoiceDialog
        isOpen={!!offer}
        title={t("Import library?")}
        counts={counts}
        message={
          merge?.tooMany
            ? t("Adding them would take your library over 25,000 pairs or 200 tags.")
            : addsNothing
              ? t("Nothing new to import: you already have all the pairs in this file.")
              : undefined
        }
        choices={[
          ...(merge && !merge.tooMany && !addsNothing
            ? [
                {
                  key: "merge",
                  icon: <PlusCircle size={20} />,
                  title: t("Add to my library"),
                  detail: t("Keeps everything you have and adds what's new."),
                },
              ]
            : []),
          ...(replaceFits
            ? [
                {
                  key: "replace",
                  icon: <RefreshCw size={20} />,
                  isDestructive: true,
                  title: t("Replace my library"),
                  detail: t("Deletes your word pairs and tags first, then imports the file."),
                  confirm: {
                    title: t("Replace your library?"),
                    message: t("{pairs} and {tags} will be deleted first. This cannot be undone.", {
                      pairs: t("{count} word pairs", { count: offer?.pairs ?? 0 }),
                      tags: t("{count} tags", { count: offer?.tags ?? 0 }),
                    }),
                    confirmText: t("Replace"),
                  },
                },
              ]
            : []),
        ]}
        cancel={{ title: t("Cancel") }}
        busy={isApplying}
        onChoose={(key) => void apply(key)}
        onCancel={() => setOffer(null)}
      />
    </>
  );
}

export default LibraryBackup;
