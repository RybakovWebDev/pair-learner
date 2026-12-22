"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useRouter } from "@/i18n/navigation";
import { BookOpen, ChevronRight, Download, Plus, RefreshCw, Tag as TagIcon, ToggleLeft, X } from "react-feather";

import styles from "./Game.module.css";

import ActionButton from "../ActionButton";
import Key from "../Key";
import PairList from "../PairList";
import { SectionCard, SectionNote, SectionRow } from "../Section";
import { StarterDialogs, type StarterDestination } from "../Starter";
import RoundSettings from "./RoundSettings";

import { useLibrary } from "@/contexts/LibraryContext";
import { libraryKindNow, pairsLastTime, rememberPairCount } from "@/data/pairCount";
import { INFINITE_ROUND, initialLearnState, learnReducer, MINIMUM_PAIRS, playablePairs, rows, shortage } from "@/game/learnScreen";
import { useGlide } from "@/hooks/useGlide";
import { useGameOptions } from "@/hooks/useGameOptions";
import { useHydrated } from "@/hooks/useHydrated";
import { readPersisted, writePersisted } from "@/hooks/usePersistentState";
import { hasModifier, isTyping, keyName } from "@/utils/keyboard";
import { formatTime } from "@/utils/helpers";
import { useI18n } from "@/i18n/I18n";
import type { Pair } from "@/constants";

/** One of the first steps: its symbol in a circle, what it is and a line about it, and an arrow. */
const firstStep = (icon: React.ReactNode, title: string, note: string) => (
  <>
    <span className={styles.stepIcon} aria-hidden='true'>
      {icon}
    </span>
    <span className={styles.stepWords}>
      <span className={styles.resultTitle}>{title}</span>
      <span className={styles.stepNote}>{note}</span>
    </span>
    <ChevronRight size={18} aria-hidden='true' />
  </>
);

/** The Learn page. Between rounds it has the round's settings, Start and the board last, so changing the number of rows
 * moves nothing else. A round has the screen to itself: the counters, the board, and Stop in reach of the thumbs. */
function Game() {
  const { t } = useI18n();
  const { library, mode, loading: userLoading } = useLibrary();
  const router = useRouter();
  const [state, dispatch] = useReducer(learnReducer, null, () =>
    initialLearnState(readPersisted("pl-row-count", 5), readPersisted("pl-match-all-tags", false)),
  );
  const { showSparkles, endlessMode, fasterRefills, mixColumns, showMistakes, fastAnimations } = useGameOptions();
  const [loadFailed, setLoadFailed] = useState(false);
  const [isChoosingTags, setIsChoosingTags] = useState(false);
  /** Starter packs or Import a list, opened from the first steps. */
  const [destination, setDestination] = useState<StarterDestination | null>(null);
  const { pairs, tags, untickedTags, matchAllTags, isGameRunning, roundLength, lastRound } = state;

  const playable = useMemo(
    () => playablePairs(pairs, tags, untickedTags, matchAllTags),
    [pairs, tags, untickedTags, matchAllTags],
  );
  const { options: rowOptions, count: rowCount } = rows(state.rowCount, playable.length, endlessMode);
  const isWaiting = userLoading || state.isLoading;
  const hydrated = useHydrated();
  // While the words are loading, the number of pairs at the last visit says which page to draw: with too few, the way to
  // add them, which then stays (it was a board and Start that went again, and the settings moved, 2026-12-19). In "Local
  // only" or not, as the first-paint script found (`data-local`) until it's known.
  const pairsBefore = hydrated ? pairsLastTime(libraryKindNow(mode)) : undefined;
  const short = isWaiting
    ? pairsBefore !== undefined && pairsBefore < MINIMUM_PAIRS
      ? shortage(new Array<Pair>(pairsBefore), [], [], [])
      : null
    : shortage(pairs, playable, tags, untickedTags, matchAllTags);

  const load = useCallback(async () => {
    if (!library) return;
    const [pairsResponse, tagsResponse] = await Promise.all([library.fetchAllPairs(), library.fetchTags()]);
    if (pairsResponse.error || tagsResponse.error) {
      console.error("Error fetching data:", pairsResponse.error || tagsResponse.error);
      setLoadFailed(true);
      return;
    }
    // tag_ids is nullable in the database; treat null as "no tags" so the tag filter can't crash.
    const loaded = pairsResponse.data.map((pair) => ({ ...pair, tag_ids: pair.tag_ids ?? [] }));
    dispatch({ type: "loaded", pairs: loaded, tags: tagsResponse.data });
    writePersisted("pl-has-tags", tagsResponse.data.length > 0); // so the next visit keeps room for their row meanwhile
    if (mode) rememberPairCount(mode, loaded.length);
  }, [library, mode]);

  // Loaded once for each library: signing in on this page (from "Local only") brings the account's words.
  const loadedLibrary = useRef<typeof library>(null);
  useEffect(() => {
    if (userLoading) return;
    if (!library) {
      router.replace("/");
    } else if (loadedLibrary.current !== library) {
      loadedLibrary.current = library;
      load();
    }
  }, [library, userLoading, router, load]);

  const { ref: pageRef, measure, glide } = useGlide();

  // Parts fade in when they arrive (a round's result, the card that asks for tags), not when the page opens: on a reload
  // every part is new, and the whole page faded in (2026-12-19). So the fade of what's there when the page first shows,
  // and again when its words have come, is over at once, before it's drawn.
  const openingDone = useRef(false);
  useLayoutEffect(() => {
    if (openingDone.current || !hydrated) return;
    // (jsdom, in the unit tests, has no animations.)
    for (const animation of pageRef.current?.getAnimations?.({ subtree: true }) ?? []) {
      const name = (animation as Partial<CSSAnimation>).animationName;
      if (name?.includes("appear")) animation.finish();
    }
    if (!isWaiting) openingDone.current = true;
  });
  const isTimed = roundLength !== INFINITE_ROUND;
  useEffect(() => {
    if (!isGameRunning || !isTimed) return;
    const timer = setInterval(() => {
      measure(); // this may be the last second
      dispatch({ type: "tick" });
    }, 1000);
    return () => clearInterval(timer);
  }, [isGameRunning, isTimed, measure]);

  // The page changes completely as a round starts or ends: begin at its top. Start / Stop moves to another place in the
  // page, which takes the keyboard focus away from it.
  const startRef = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const wasRunning = useRef(false);
  useLayoutEffect(() => {
    if (wasRunning.current === isGameRunning) return;
    wasRunning.current = isGameRunning;
    window.scrollTo(0, 0);
    if (refocus.current) startRef.current?.focus({ preventScroll: true });
    refocus.current = false;
    glide();
  }, [isGameRunning, glide]);

  const handleStart = () => {
    measure();
    refocus.current = document.activeElement === startRef.current;
    setIsChoosingTags(false);
    dispatch({ type: isGameRunning ? "stop" : "start" });
  };

  // Space starts a round, Escape stops it and R brings other words, unless the key means something to what has the focus.
  const canStart = !isWaiting && !short;
  const toggleRound = useRef(handleStart);
  useEffect(() => {
    toggleRound.current = handleStart;
  });
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.repeat || e.defaultPrevented || hasModifier(e)) return;
      if (isGameRunning && e.key === "Escape") toggleRound.current();
      if (!isGameRunning && canStart && keyName(e) === "r" && !isTyping(e.target)) dispatch({ type: "refresh" });
      if (isGameRunning || !canStart || e.key !== " ") return;
      const usesSpace = "button, a, textarea, select, input:not([type='radio'], [type='range'])";
      if ((e.target as Element | null)?.closest?.(usesSpace)) return;
      e.preventDefault(); // it would scroll the page
      toggleRound.current();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isGameRunning, canStart]);

  // After a round the tabs wait until Start is back in its place: see TabBar.module.css.
  const [hasPlayed, setHasPlayed] = useState(false);
  if (isGameRunning && !hasPlayed) setHasPlayed(true);

  // The buttons say which key does the same for a moment when they appear, and later under the mouse.
  const [showsKeys, setShowsKeys] = useState(true);
  const [keysFor, setKeysFor] = useState(isGameRunning);
  if (keysFor !== isGameRunning) {
    setKeysFor(isGameRunning);
    setShowsKeys(true);
  }
  useEffect(() => {
    if (isWaiting || !showsKeys) return;
    const timer = setTimeout(() => setShowsKeys(false), 3000);
    return () => clearTimeout(timer);
  }, [isWaiting, showsKeys, isGameRunning]);

  // The last result fades out before it goes, and what's below glides up.
  const [isClearing, setIsClearing] = useState(false);
  useEffect(() => {
    if (!isClearing) return;
    const timer = setTimeout(() => {
      measure();
      dispatch({ type: "clearLastRound" });
      setIsClearing(false);
    }, 120);
    return () => clearTimeout(timer);
  }, [isClearing, measure]);
  useLayoutEffect(() => {
    if (!lastRound) glide();
  }, [lastRound, glide]);

  const handlePairSolved = useCallback(() => dispatch({ type: "solved" }), []);
  const handlePairMistake = useCallback(() => dispatch({ type: "mistake" }), []);

  if (loadFailed) {
    return (
      <div className={styles.loadingScreen}>
        <div className={styles.loadFailed}>
          <p>{t("Your word pairs could not be loaded.")}</p>
          <ActionButton
            icon={<RefreshCw size={20} />}
            onClick={() => {
              setLoadFailed(false);
              load();
            }}
          >
            {t("Try again")}
          </ActionButton>
        </div>
      </div>
    );
  }

  const setMatchAllTags = (on: boolean) => {
    dispatch({ type: "matchAllTags", on });
    writePersisted("pl-match-all-tags", on);
  };

  // While the words are loading, the page is there already: the round can be set up, and the board has placeholders.
  // On a wide screen the second card takes the board's place.
  const settings = (
    <div key='settings' data-fades data-tour='learnOptions' className={`${styles.part} ${short && !short.tagsHelp ? styles.beside : ""}`}>
      <RoundSettings
        state={state}
        dispatch={dispatch}
        rowCount={rowCount}
        rowOptions={rowOptions}
        onRowCountChange={(count) => {
          dispatch({ type: "rowCount", rows: count });
          writePersisted("pl-row-count", count);
        }}
        onMatchAllTagsChange={setMatchAllTags}
        isShort={short !== null}
        expectsTags={isWaiting && hydrated && readPersisted("pl-has-tags", false)}
        isChoosingTags={isChoosingTags}
        onChoosingTagsChange={setIsChoosingTags}
      />
    </div>
  );

  const result = lastRound && (
    <div key='result' data-fades className={styles.part} data-leaves={isClearing || undefined}>
      <SectionCard>
        <div className={styles.result} role='status'>
          <div>
            <p className={styles.resultTitle}>{t("Last round results")}</p>
            <p>
              {t("{count} matches", { count: lastRound.matches })}
              {showMistakes && (
                <>
                  {" · "}
                  <span className={styles.mistakes}>{t("{count} mistakes", { count: lastRound.mistakes })}</span>
                </>
              )}
            </p>
          </div>
          <button type='button' aria-label={t("Clear last round results")} onClick={() => setIsClearing(true)}>
            <X size={20} />
          </button>
        </div>
      </SectionCard>
    </div>
  );

  const startButton = (
    <button
      key='start'
      ref={startRef}
      type='button'
      className={styles.startButton}
      data-tour='learnStart'
      onClick={handleStart}
      disabled={isWaiting}
      aria-keyshortcuts={isGameRunning ? "Escape" : "Space"}
      data-glides
    >
      <span data-text>{isGameRunning ? t("Stop") : t("Start")}</span>
      <span className={styles.key} data-shows={showsKeys || undefined} aria-hidden='true'>
        <Key>{isGameRunning ? t("Esc") : t("Space")}</Key>
      </span>
    </button>
  );

  const board = (
    <div key='board' className={styles.board} data-tour='learnBoard' style={{ "--rows": rowCount } as React.CSSProperties}>
      <PairList
        numPairs={rowCount}
        isGameRunning={isGameRunning}
        refreshTrigger={state.refreshTrigger}
        pairs={isWaiting ? null : playable}
        onPairSolved={handlePairSolved}
        onPairMistake={handlePairMistake}
        endlessMode={endlessMode}
        fasterRefills={endlessMode && fasterRefills}
        showSparkles={showSparkles}
        mixColumns={mixColumns}
        fastAnimations={fastAnimations}
      />
    </div>
  );

  // Keyed lists, so the board and the button stay the same elements when their order changes.
  if (isGameRunning) {
    return (
      <section
        ref={pageRef}
        className={styles.round}
        data-round
        data-timed={isTimed || undefined}
        data-few-rows={rowCount <= 3 || undefined}
        style={{ "--rows": rowCount } as React.CSSProperties}
      >
        {[
          <div key='counters' data-fades className={styles.counters}>
            {isTimed && (
              <p className={styles.timer} role='timer'>
                {formatTime(state.timeRemaining)}
              </p>
            )}
            <div className={styles.statistics} aria-live='polite'>
              <div>
                <p>{t("Matches:")}</p>
                <p>{state.solvedPairs}</p>
              </div>
              {showMistakes && (
                <div>
                  <p>{t("Mistakes:")}</p>
                  <p className={styles.mistakes}>{state.mistakePairs}</p>
                </div>
              )}
            </div>
          </div>,
          <div key='above' className={styles.above} />,
          board,
          startButton,
          <div key='below' className={styles.below} />,
        ]}
      </section>
    );
  }

  const shortageCard = short && (
    // The tour's "Play a round" points here while there's no Start yet.
    <div key='shortage' data-fades data-tour='learnStart' className={`${styles.part} ${short.tagsHelp ? styles.beside : ""}`}>
      <SectionCard>
        <SectionRow>
          <div>
            <p className={styles.resultTitle}>{short.title}</p>
            {!short.firstSteps && <SectionNote>{short.hint}</SectionNote>}
          </div>
          {short.matchAllHelps && (
            <ActionButton
              icon={<ToggleLeft size={20} />}
              aria-label={`${t("Turn off")}: ${t("Only pairs with all selected tags")}`}
              onClick={() => setMatchAllTags(false)}
            >
              {t("Turn off")}
            </ActionButton>
          )}
          {short.tagsHelp && (
            <ActionButton icon={<TagIcon size={20} />} onClick={() => setIsChoosingTags(true)}>
              {t("Choose tags")}
            </ActionButton>
          )}
          {short.wordsHelp && !short.firstSteps && (
            <Link href='/edit' className={styles.addWords}>
              <Plus size={20} />
              {t("Add words")}
            </Link>
          )}
        </SectionRow>
        {/* The three ways to get words, as in the app: by hand, from a starter pack, or a whole list. */}
        {short.firstSteps && (
          <>
            <SectionRow dense>
              <Link href='/edit' className={styles.step}>
                {firstStep(<Plus size={20} />, t("Add your own words"), t("Create word pairs in any language."))}
              </Link>
            </SectionRow>
            <SectionRow dense>
              <button type='button' className={styles.step} onClick={() => setDestination("packs")} disabled={isWaiting}>
                {firstStep(<BookOpen size={20} />, t("Explore starter packs"), t("Try them without saving, or add the words you like."))}
              </button>
            </SectionRow>
            <SectionRow dense>
              <button type='button' className={styles.step} onClick={() => setDestination("import")} disabled={isWaiting}>
                {firstStep(<Download size={20} />, t("Import a list"), t("Paste two columns or choose a CSV or Excel file."))}
              </button>
            </SectionRow>
          </>
        )}
      </SectionCard>
    </div>
  );

  // Beside the page's parts, not in the card that opens them: the card goes once there are five pairs, and a sheet in it
  // would go with it, in the middle of adding.
  const starter = (
    <StarterDialogs
      key='starter'
      destination={destination}
      library={library}
      onClose={() => setDestination(null)}
      onImported={() => void load()}
      onPacksChanged={() => void load()}
    />
  );

  return (
    // The chosen number of rows is only known in the browser: until then the server's page shows just its title.
    <section ref={pageRef} className={styles.page} data-bare={!hydrated || undefined} data-played={hasPlayed || undefined} aria-busy={isWaiting || undefined}>
      {[
        <h1 key='title' data-fades>
          {t("Learn")}
        </h1>,
        // When only the tags leave too few pairs, the settings stay where they are: that's where the tags are ticked.
        ...(short
          ? [...(short.tagsHelp ? [settings, shortageCard] : [shortageCard, settings]), result]
          : [
              settings,
              <div key='refresh' data-fades className={styles.part}>
                <ActionButton
                  icon={<RefreshCw size={20} />}
                  onClick={() => dispatch({ type: "refresh" })}
                  disabled={isWaiting}
                  aria-keyshortcuts='R'
                >
                  {t("Refresh list")}
                  <span className={styles.key} data-shows={showsKeys || undefined} aria-hidden='true'>
                    <Key>R</Key>
                  </span>
                </ActionButton>
              </div>,
              startButton,
              result,
              board,
            ]),
        starter,
      ]}
    </section>
  );
}

export default Game;
