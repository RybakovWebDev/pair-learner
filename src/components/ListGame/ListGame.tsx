"use client";
import { ChangeEvent, useId, useMemo, useRef, useState } from "react";
import { File as FileIcon, Play } from "react-feather";

import styles from "./ListGame.module.css";

import ActionButton from "../ActionButton";
import LanguagePicker from "../LanguagePicker";
import WordBoard from "../WordBoard";

import type { Pair } from "@/constants";
import { MINIMUM_PAIRS } from "@/game/learnScreen";
import { useStarterWords } from "@/hooks/useStarterWords";
import { useI18n } from "@/i18n/I18n";
import type { StarterWords } from "@/site/starterWords";
import { notesOf, pastedFile, planImport } from "@/utils/fileUtils";
import { asPairs, importedPairs } from "@/utils/wordList";

/** Nothing is in it: every pair of the list is new. */
const NO_LIBRARY: Parameters<typeof planImport>[1] = { fetchAllPairs: async () => ({ data: [], error: null }) };

const OWN = "own";

/** A list to paste or to open from a file, and a board that plays it at once. It's read as Import a list reads it, by the
 * same code, and stays in the page: nothing is sent or saved. An example in the language chosen is there to begin with.
 * A list of the visitor's own is an option in the same menu, so looking at an example doesn't lose it. */
function ListGame({ words }: { words: StarterWords }) {
  const { t } = useI18n();
  const id = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLElement>(null);
  const { entries, wanted, choose, failed } = useStarterWords(words);
  const [own, setOwn] = useState<string | null>(null);
  const [showsOwn, setShowsOwn] = useState(false);
  /** The pairs of a list that was played. Null: the example's. */
  const [played, setPlayed] = useState<Pair[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const examplePairs = useMemo(() => importedPairs(entries), [entries]);
  const text = showsOwn ? (own ?? "") : entries.map((entry) => `${entry.first}, ${entry.second}`).join("\n");
  const write = (value: string) => {
    setOwn(value);
    setShowsOwn(true);
  };

  const play = async (file: File, fromFile = false) => {
    setBusy(true);
    setError(null);
    setNotes([]);
    const plan = await planImport(file, NO_LIBRARY);
    setBusy(false);
    if (!plan.ok) return setError(plan.error ?? null);
    const { picked } = plan;
    // A file's pairs are shown in the field too, to look at and to change.
    if (fromFile) write(picked.pairs.map((pair) => `${pair.word1}, ${pair.word2}`).join("\n"));
    if (picked.pairs.length < MINIMUM_PAIRS) return setError(t("Add at least {min} pairs to play.", { min: MINIMUM_PAIRS }));
    setPlayed(asPairs(picked.pairs));
    // (What went over the limit of one import can't be imported "again" here.)
    setNotes([t("{count} pairs", { count: picked.pairs.length }), ...notesOf({ ...picked, didNotFit: 0 })]);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    boardRef.current?.scrollIntoView({ block: "nearest", behavior: still ? "instant" : "smooth" });
  };

  const chooseList = (value: string) => {
    if (value === OWN) {
      setShowsOwn(true);
      return void play(pastedFile(own ?? ""));
    }
    setShowsOwn(false);
    setPlayed(null);
    setNotes([]);
    setError(null);
    choose(value);
  };

  const chooseFile = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (file) void play(file, true);
  };

  return (
    <>
      <section className={styles.card}>
        <LanguagePicker
          label={t("Example list")}
          value={showsOwn ? OWN : wanted}
          onChange={chooseList}
          languages={words.languages}
          known={words.known}
          other={own === null ? undefined : { value: OWN, name: t("Your list") }}
        />
        <div>
          <label className={styles.label} htmlFor={`${id}-list`}>
            {t("Your list")}
          </label>
          <p className={styles.note} id={`${id}-how`}>
            {t("Paste two columns separated by a tab or comma, one pair per line.")}
          </p>
        </div>
        <textarea
          id={`${id}-list`}
          className={styles.list}
          aria-describedby={`${id}-how`}
          value={text}
          onChange={(e) => write(e.target.value)}
          rows={6}
          autoCapitalize='none'
          autoCorrect='off'
          spellCheck={false}
        />
        <div className={styles.buttons}>
          <ActionButton icon={<Play size={20} />} disabled={text.trim() === ""} busy={busy} onClick={() => void play(pastedFile(text))}>
            {t("Play this list")}
          </ActionButton>
          <input
            ref={fileRef}
            type='file'
            accept='.csv,.xlsx,.xls'
            onChange={chooseFile}
            hidden
            aria-label={t("Import word pairs from CSV or Excel file")}
          />
          <ActionButton icon={<FileIcon size={20} />} disabled={busy} onClick={() => fileRef.current?.click()}>
            {t("Choose CSV or Excel")}
          </ActionButton>
        </div>
        <div aria-live='polite'>
          {error || failed ? (
            <p className={styles.error}>{error ?? t("The words could not be loaded. Check your connection and try again.")}</p>
          ) : (
            <p className={styles.note}>
              {notes.length > 0 ? notes.join(" · ") : t("Your list stays in this browser. It isn’t uploaded or saved.")}
            </p>
          )}
        </div>
      </section>

      <WordBoard ref={boardRef} pairs={played ?? examplePairs} />
    </>
  );
}

export default ListGame;
