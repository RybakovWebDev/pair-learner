"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { LazyMotion } from "framer-motion";
import { useRouter } from "@/i18n/navigation";

import styles from "./EditWords.module.css";

import SegmentSwitch from "../SegmentSwitch";
import Corner from "./Corner";
import HelpAndImport from "./HelpAndImport";
import TagsSection from "./TagsSection";
import WordsSection from "./WordsSection";
import { useCardKeys } from "./useCardKeys";

import { useLibrary } from "@/contexts/LibraryContext";
import type { Library } from "@/data/library";
import { WordEditorStore } from "@/editor/wordEditorStore";
import { msg } from "@/i18n/translate";
import { onlyIf } from "@/utils/onlyIf";
import { useI18n } from "@/i18n/I18n";

const loadFeatures = () => import("../../featuresMax").then((res) => res.default);

type SectionName = "words" | "tags";

const SECTIONS: { value: SectionName; title: string }[] = [
  { value: "words", title: msg("Words") },
  { value: "tags", title: msg("Tags") },
];

/** Until the library is known, the editor works on nothing: it looks as it does while loading. */
const NO_LIBRARY = { userId: "" } as Library;

function EditWords() {
  const { library, loading } = useLibrary();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !library) router.replace("/");
  }, [library, loading, router]);

  const store = useMemo(() => new WordEditorStore(library ?? NO_LIBRARY), [library]);

  if (!library && !loading) return null; // on their way to the home page
  return <Editor store={store} library={library} />;
}

/** The Word Editor: help and import, then the Words and Tags sections, of which one shows. Without a `library` it looks as
 * it does while the words are loading. */
function Editor({ store, library }: { store: WordEditorStore; library: Library | null }) {
  const userId = library?.userId ?? "";
  const { t } = useI18n();
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  const [section, setSection] = useState<SectionName>("words");
  const [isImporting, setIsImporting] = useState(false);
  const [focusTag, setFocusTag] = useState<string | null>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);
  const keys = useCardKeys(store, section === "words" ? wordsRef : tagsRef);

  useEffect(() => {
    if (!userId) return;
    void store.load();
    const saveWhenHidden = () => document.visibilityState === "hidden" && store.saveComplete();
    // The browser asks before it closes a page that's still saving, which also gives the save its time.
    const askBeforeClosing = (e: BeforeUnloadEvent) => {
      store.saveComplete();
      if (store.hasUnsaved) e.preventDefault();
    };
    document.addEventListener("visibilitychange", saveWhenHidden);
    window.addEventListener("beforeunload", askBeforeClosing);
    return () => {
      document.removeEventListener("visibilitychange", saveWhenHidden);
      window.removeEventListener("beforeunload", askBeforeClosing);
      store.dispose();
    };
  }, [store, userId]);

  const leaveKeys = keys.leave;
  const show = useCallback(
    (next: SectionName, options?: { keepOpen: boolean }) => {
      (document.activeElement as HTMLElement | null)?.blur();
      store.leaveSection(next === "tags" ? "words" : "tags", options);
      leaveKeys();
      setSection(next);
      if (next === "tags") void store.loadTagUse();
    },
    [store, leaveKeys],
  );

  // Stable, so that the cards (there can be thousands in a search) aren't drawn again with every key press.
  const createTag = useCallback(() => {
    show("tags", { keepOpen: true }); // the pair that wants the tag may be half typed
    setFocusTag(store.addTag());
  }, [show, store]);

  const scrollToList = () => {
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    controlsRef.current?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
  };

  return (
    <LazyMotion features={loadFeatures}>
      <div className={styles.page} data-if={onlyIf("signed-in", !userId)}>
        <h1>{t("Word Editor")}</h1>

        <HelpAndImport
          library={library}
          isOff={state.status !== "ready" || store.isAdding || state.query !== "" || state.isSelecting}
          isImporting={isImporting}
          onImportingChange={setIsImporting}
          onImported={store.addImported}
          scrollToList={scrollToList}
        />

        <div className={styles.switch} data-tour='wordsSections'>
          <SegmentSwitch
            kind='tabs'
            label={t("Section")}
            options={SECTIONS.map((section) => ({ ...section, title: t(section.title) }))}
            value={section}
            onChange={(next) => next !== section && show(next)}
          />
        </div>

        {/* Both sections are always there, side by side, so nothing has to be built during the slide. */}
        <div className={styles.sections}>
          <div ref={wordsRef} className={styles.section} data-side='left' data-hidden={section !== "words" || undefined} inert={section !== "words"}>
            <WordsSection
              store={store}
              state={state}
              isImporting={isImporting}
              controlsRef={controlsRef}
              currentKey={keys.current}
              onCreateTag={createTag}
            />
          </div>
          <div ref={tagsRef} className={styles.section} data-side='right' data-hidden={section !== "tags" || undefined} inert={section !== "tags"}>
            <TagsSection store={store} state={state} focusKey={focusTag} onFocusKeyChange={setFocusTag} currentKey={keys.current} />
          </div>
        </div>
      </div>
      <Corner store={store} undos={state.undos} mode={keys.current ? keys.mode : null} hasTags={section === "words"} />
    </LazyMotion>
  );
}

export default EditWords;
