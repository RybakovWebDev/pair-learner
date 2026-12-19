"use client";
import { ChangeEvent, Fragment, useRef, useState } from "react";
import { ChevronDown, Download, HelpCircle } from "react-feather";

import styles from "./EditWords.module.css";

import ActionButton from "../ActionButton";
import Key from "../Key";
import { SectionCard, SectionRow } from "../Section";

import type { Pair } from "@/constants";
import type { Library } from "@/data/library";
import { readLibraryFile } from "@/data/libraryFile";
import { handleFileImport, MAX_PAIRS } from "@/utils/fileUtils";
import { msg } from "@/i18n/translate";
import { AnimateChangeInHeight } from "@/utils/helpers";
import { useI18n } from "@/i18n/I18n";
import { Link } from "@/i18n/navigation";
import { rich } from "@/i18n/rich";

interface HelpAndImportProps {
  library: Library | null;
  isOff: boolean;
  isImporting: boolean;
  onImportingChange: (isImporting: boolean) => void;
  onImported: (pairs: Pair[]) => void;
  scrollToList: () => void;
}

/** The card above the Words / Tags switch: how the page works, and importing a file. */
function HelpAndImport({ library, isOff, isImporting, onImportingChange, onImported, scrollToList }: HelpAndImportProps) {
  const { t } = useI18n();
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !library) return;
    setMessage(null);
    onImportingChange(true);

    // A whole library (from Export library) is restored on the Account page, which keeps its tags and words exactly.
    if (/\.xlsx$/i.test(file.name) && (await readLibraryFile(file)).kind === "library") {
      setMessage({ text: t("This is a library file. Use Import library on the Account page to restore it with its tags."), isError: true });
      onImportingChange(false);
      input.value = "";
      return;
    }

    const result = await handleFileImport(file, library, (saved, total) => setProgress({ saved, total }));
    setProgress(null);
    if (result.insertedPairs?.length) onImported(result.insertedPairs);
    if (!result.success) {
      setMessage({ text: result.error ?? "", isError: true });
    } else {
      setMessage({ text: result.successMessage, isError: false });
      // Down to the new pairs, unless the message above them has more to say.
      if (!result.hasNotes && result.insertedPairs.length) scrollToList();
    }
    onImportingChange(false);
    input.value = "";
  };

  return (
    <SectionCard>
      {/* Only in "Local only". Until the library is known, it's on the page for the CSS to show (it came a moment late). */}
      {(library === null || library?.kind === "local") && (
        <SectionRow onlyIf={library === null ? "local" : undefined}>
          <p className={styles.localNote}>
            {rich(t("Saved in this browser only. <link>Back up your words</link> to keep a copy."), {
              link: (text) => <Link href='/account'>{text}</Link>,
            })}
          </p>
        </SectionRow>
      )}
      <SectionRow>
        <button
          type='button'
          className={styles.helpButton}
          aria-expanded={isHelpOpen}
          aria-controls='editor-help'
          onClick={() => setIsHelpOpen(!isHelpOpen)}
        >
          <HelpCircle size={22} />
          {t("How this page works")}
          <ChevronDown size={20} data-open={isHelpOpen || undefined} />
        </button>
        <AnimateChangeInHeight className={styles.helpFold}>
          <div id='editor-help'>{isHelpOpen && <HelpTopics />}</div>
        </AnimateChangeInHeight>
      </SectionRow>

      <SectionRow>
        <input
          ref={fileInputRef}
          type='file'
          accept='.csv,.xlsx,.xls'
          onChange={importFile}
          hidden
          aria-label={t("Import word pairs from CSV or Excel file")}
        />
        <ActionButton
          icon={<Download size={20} />}
          data-tour='wordsImport'
          busy={isImporting}
          disabled={isOff}
          onClick={() => {
            setMessage(null);
            fileInputRef.current?.click();
          }}
        >
          <span className={styles.importLabel}>
            {progress?.saved
              ? t("Importing {saved} of {total}", { saved: progress.saved, total: progress.total })
              : isImporting
                ? t("Importing...")
                : t("Import word pairs")}
          </span>
        </ActionButton>
        <div aria-live='polite' className={styles.message}>
          {message?.text && <p className={message.isError ? styles.error : undefined}>{message.text}</p>}
        </div>
      </SectionRow>
    </SectionCard>
  );
}

const SHORTCUTS: [keys: string[], what: string][] = [
  [["N"], msg("Add a pair, or a tag in the Tags section")],
  [["S"], msg("Search")],
  [["←", "→"], msg("Highlight the previous or next card (also K and J)")],
  [[msg("Enter")], msg("Edit the highlighted card")],
  [["T"], msg("Choose its tags")],
  [["D"], msg("Delete it; Enter confirms")],
  [[msg("Esc")], msg("Go back one step")],
  [["⌘ / Ctrl", "Z"], msg("Undo a deletion")],
];

function HelpTopics() {
  const { t } = useI18n();
  return (
    <div className={styles.help}>
      <div>
        <h3>{t("Basics")}</h3>
        <p>{t("Here you add, change and remove your word pairs.")}</p>
        <p>
          {t(
            "There is no save button. A change is kept as soon as you leave the field, and a new pair is added once it has both words. Enter moves on, and Escape undoes what you typed.",
          )}
        </p>
      </div>
      <div>
        <h3>{t("Tags")}</h3>
        <p>
          {t(
            "Each pair can have tags, which you can use in any way you like: one for each language (English, German, Japanese), or for kinds of words (Family, Food, Animals).",
          )}
        </p>
        <p>
          {t(
            "Click a pair's tags row to tick or untick its tags. On the Learn page you can then play with the words of the tags you choose.",
          )}
        </p>
      </div>
      <div>
        <h3>{t("Importing")}</h3>
        <p>
          {t(
            "Choose a two-column CSV or Excel file up to 2 MB, one pair per row. One import adds up to {count} pairs and skips those you already have. Words are shortened at the first comma or after 35 characters.",
            { count: MAX_PAIRS },
          )}
        </p>
      </div>
      <div className={styles.keyboard}>
        <h3>{t("Keyboard")}</h3>
        <p>{t("These work whenever you aren't typing in a field.")}</p>
        <dl>
          {SHORTCUTS.map(([keys, what]) => (
            <Fragment key={what}>
              <dt>
                {keys.map((key) => (
                  <Key key={key}>{t(key)}</Key>
                ))}
              </dt>
              <dd>{t(what)}</dd>
            </Fragment>
          ))}
        </dl>
      </div>
      <div>
        <h3>{t("Coming from Duolingo?")}</h3>
        <p>
          {t(
            "A browser extension such as Duolingo Ninja can save all the words you know in Duolingo as a table, which you can import here.",
          )}
        </p>
      </div>
    </div>
  );
}

export default HelpAndImport;
