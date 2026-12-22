"use client";
import { Fragment, useState } from "react";
import { BookOpen, ChevronDown, Download, HelpCircle } from "react-feather";

import styles from "./EditWords.module.css";

import ActionButton from "../ActionButton";
import Key from "../Key";
import { SectionCard, SectionNote, SectionRow } from "../Section";
import { StarterDialogs, useWordsTools, type StarterDestination } from "../Starter";

import type { Pair } from "@/constants";
import type { Library } from "@/data/library";
import { useHydrated } from "@/hooks/useHydrated";
import { MAX_PAIRS } from "@/utils/fileUtils";
import { msg } from "@/i18n/translate";
import { AnimateChangeInHeight } from "@/utils/helpers";
import { useI18n } from "@/i18n/I18n";
import { Link } from "@/i18n/navigation";
import { rich } from "@/i18n/rich";

interface HelpAndImportProps {
  library: Library | null;
  isOff: boolean;
  onImported: (pairs: Pair[]) => void;
  /** A starter pack added or removed pairs and tags. */
  onPacksChanged: () => void;
  scrollToList: () => void;
}

/** The card above the Words / Tags switch: how the page works, then starter packs and importing a list, each a button
 * with a line on what it's for (as in the app). Settings > Word Editor can hide either button. */
function HelpAndImport({ library, isOff, onImported, onPacksChanged, scrollToList }: HelpAndImportProps) {
  const { t } = useI18n();
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  const [destination, setDestination] = useState<StarterDestination | null>(null);
  const tools = useWordsTools();
  // What's hidden is only known in the browser. Until then both are on the page, and the CSS hides one that the
  // first-paint script found put away (`data-if`), so it doesn't show for a moment on a reload.
  const hydrated = useHydrated();
  const showsPacks = !hydrated || tools.showsPacks;
  const showsImport = !hydrated || tools.showsImport;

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
      <div data-tour='wordsImport' className={styles.tools}>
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

        {showsPacks && (
          <SectionRow onlyIf={hydrated ? undefined : "packs"}>
            <SectionNote>{t("Try them without saving, or add the words you like.")}</SectionNote>
            <ActionButton
              icon={<BookOpen size={20} />}
              disabled={isOff}
              onClick={() => {
                setMessage(null);
                setDestination("packs");
              }}
            >
              {t("Starter packs")}
            </ActionButton>
          </SectionRow>
        )}

        {showsImport && (
          <SectionRow onlyIf={hydrated ? undefined : "import"}>
            <SectionNote>{t("Paste two columns or choose a CSV or Excel file.")}</SectionNote>
            <ActionButton
              icon={<Download size={20} />}
              disabled={isOff}
              onClick={() => {
                setMessage(null);
                setDestination("import");
              }}
            >
              {t("Import a list")}
            </ActionButton>
            <div aria-live='polite' className={styles.message}>
              {message?.text && <p className={message.isError ? styles.error : undefined}>{message.text}</p>}
            </div>
          </SectionRow>
        )}
      </div>

      <StarterDialogs
        destination={destination}
        library={library}
        onClose={() => setDestination(null)}
        onImported={(outcome) => {
          if (outcome.insertedPairs.length) onImported(outcome.insertedPairs);
          setMessage({ text: outcome.text, isError: outcome.isError });
          // Down to the new pairs, unless the message above them has more to say.
          if (!outcome.isError && !outcome.hasNotes && outcome.insertedPairs.length) scrollToList();
        }}
        onPacksChanged={onPacksChanged}
      />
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
            "Click a pair's tags row to select or deselect its tags. On the Learn page you can then play with the words of the tags you choose.",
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
