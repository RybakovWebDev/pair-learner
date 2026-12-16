"use client";
import { ChangeEvent, Fragment, useRef, useState } from "react";
import { ChevronDown, Download, HelpCircle } from "react-feather";

import styles from "./EditWords.module.css";

import ActionButton from "../ActionButton";
import Key from "../Key";
import { SectionCard, SectionRow } from "../Section";

import type { Pair } from "@/constants";
import { grouped, handleFileImport, MAX_PAIRS } from "@/utils/fileUtils";
import { AnimateChangeInHeight } from "@/utils/helpers";

interface HelpAndImportProps {
  userId: string;
  isOff: boolean;
  isImporting: boolean;
  onImportingChange: (isImporting: boolean) => void;
  onImported: (pairs: Pair[]) => void;
  scrollToList: () => void;
}

/** The card above the Words / Tags switch: how the page works, and importing a file. */
function HelpAndImport({ userId, isOff, isImporting, onImportingChange, onImported, scrollToList }: HelpAndImportProps) {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    setMessage(null);
    onImportingChange(true);

    const result = await handleFileImport(file, userId, (saved, total) => setProgress({ saved, total }));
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
      <SectionRow>
        <button
          type='button'
          className={styles.helpButton}
          aria-expanded={isHelpOpen}
          aria-controls='editor-help'
          onClick={() => setIsHelpOpen(!isHelpOpen)}
        >
          <HelpCircle size={22} />
          How this page works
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
          aria-label='Import word pairs from CSV or Excel file'
        />
        <ActionButton
          icon={<Download size={20} />}
          busy={isImporting}
          disabled={isOff}
          onClick={() => {
            setMessage(null);
            fileInputRef.current?.click();
          }}
        >
          <span className={styles.importLabel}>
            {progress?.saved
              ? `Importing ${grouped(progress.saved)} of ${grouped(progress.total)}`
              : isImporting
                ? "Importing..."
                : "Import word pairs"}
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
  [["N"], "Add a pair, or a tag in the Tags section"],
  [["S"], "Search"],
  [["←", "→"], "Highlight the previous or next card (also K and J)"],
  [["Enter"], "Edit the highlighted card"],
  [["T"], "Choose its tags"],
  [["D"], "Delete it; Enter confirms"],
  [["Esc"], "Go back one step"],
  [["⌘ / Ctrl", "Z"], "Undo a deletion"],
];

const HelpTopics = () => (
  <div className={styles.help}>
    <div>
      <h3>Basics</h3>
      <p>Here you add, change and remove your word pairs.</p>
      <p>
        There is no save button. A change is kept as soon as you leave the field, and a new pair is added once it has both
        words. Enter moves on, and Escape undoes what you typed.
      </p>
    </div>
    <div>
      <h3>Tags</h3>
      <p>
        Each pair can have tags, which you can use in any way you like: one for each language (English, German, Japanese),
        or for kinds of words (Family, Food, Animals).
      </p>
      <p>
        Click a pair&apos;s tags row to tick or untick its tags. On the Learn page you can then play with the words of the
        tags you choose.
      </p>
    </div>
    <div>
      <h3>Importing</h3>
      <p>
        Choose a two-column CSV or Excel file up to 2 MB, one pair per row. One import adds up to {grouped(MAX_PAIRS)} pairs
        and skips those you already have. Words are shortened at the first comma or after 35 characters.
      </p>
    </div>
    <div className={styles.keyboard}>
      <h3>Keyboard</h3>
      <p>These work whenever you aren&apos;t typing in a field.</p>
      <dl>
        {SHORTCUTS.map(([keys, what]) => (
          <Fragment key={what}>
            <dt>
              {keys.map((key) => (
                <Key key={key}>{key}</Key>
              ))}
            </dt>
            <dd>{what}</dd>
          </Fragment>
        ))}
      </dl>
    </div>
    <div>
      <h3>Coming from Duolingo?</h3>
      <p>
        A browser extension such as Duolingo Ninja can save all the words you know in Duolingo as a table, which you can
        import here.
      </p>
    </div>
  </div>
);

export default HelpAndImport;
