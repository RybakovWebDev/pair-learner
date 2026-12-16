"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, RefreshCw, Tag as TagIcon, X } from "react-feather";

import styles from "./Game.module.css";

import ActionButton from "../ActionButton";
import PairList from "../PairList";
import { SectionCard, SectionNote, SectionRow } from "../Section";
import Spinner from "../Spinner";
import RoundSettings from "./RoundSettings";

import { useUserContext } from "@/contexts/UserContext";
import { fetchAllPairs } from "@/data/pairs";
import { fetchTags } from "@/data/tags";
import { INFINITE_ROUND, initialLearnState, learnReducer, playablePairs, rows, shortage } from "@/game/learnScreen";
import { useGameOptions } from "@/hooks/useGameOptions";
import { readPersisted, writePersisted } from "@/hooks/usePersistentState";
import { formatTime } from "@/utils/helpers";

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** The Learn page. Between rounds it has the round's settings, Start and the board last, so changing the number of rows
 * moves nothing else. A round has the screen to itself: the counters, the board, and Stop in reach of the thumbs. */
function Game() {
  const { user, loading: userLoading } = useUserContext();
  const router = useRouter();
  const [state, dispatch] = useReducer(learnReducer, null, () => initialLearnState(readPersisted("pl-row-count", 5)));
  const { showSparkles, endlessMode, mixColumns, showMistakes, fastAnimations } = useGameOptions();
  const [loadFailed, setLoadFailed] = useState(false);
  const [isChoosingTags, setIsChoosingTags] = useState(false);
  const { pairs, tags, untickedTags, isGameRunning, roundLength, lastRound } = state;

  const playable = useMemo(() => playablePairs(pairs, tags, untickedTags), [pairs, tags, untickedTags]);
  const { options: rowOptions, count: rowCount } = rows(state.rowCount, playable.length, endlessMode);
  const short = shortage(pairs, playable, tags, untickedTags);

  const userId = user?.id;
  const load = useCallback(async () => {
    if (!userId) return;
    const [pairsResponse, tagsResponse] = await Promise.all([fetchAllPairs(userId), fetchTags(userId)]);
    if (pairsResponse.error || tagsResponse.error) {
      console.error("Error fetching data:", pairsResponse.error || tagsResponse.error);
      setLoadFailed(true);
      return;
    }
    // tag_ids is nullable in the database; treat null as "no tags" so the tag filter can't crash.
    const loaded = pairsResponse.data.map((pair) => ({ ...pair, tag_ids: pair.tag_ids ?? [] }));
    dispatch({ type: "loaded", pairs: loaded, tags: tagsResponse.data });
  }, [userId]);

  const hasStartedLoading = useRef(false);
  useEffect(() => {
    if (userLoading) return;
    if (!userId) {
      router.replace("/");
    } else if (!hasStartedLoading.current) {
      hasStartedLoading.current = true;
      load();
    }
  }, [userId, userLoading, router, load]);

  const isTimed = roundLength !== INFINITE_ROUND;
  useEffect(() => {
    if (!isGameRunning || !isTimed) return;
    const timer = setInterval(() => dispatch({ type: "tick" }), 1000);
    return () => clearInterval(timer);
  }, [isGameRunning, isTimed]);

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
  }, [isGameRunning]);

  const handleStart = () => {
    refocus.current = document.activeElement === startRef.current;
    setIsChoosingTags(false);
    dispatch({ type: isGameRunning ? "stop" : "start" });
  };

  const handlePairSolved = useCallback(() => dispatch({ type: "solved" }), []);
  const handlePairMistake = useCallback(() => dispatch({ type: "mistake" }), []);

  if (userLoading || state.isLoading) {
    return (
      <div className={styles.loadingScreen}>
        {loadFailed ? (
          <div className={styles.loadFailed}>
            <p>Your word pairs could not be loaded.</p>
            <ActionButton
              icon={<RefreshCw size={20} />}
              onClick={() => {
                setLoadFailed(false);
                load();
              }}
            >
              Try again
            </ActionButton>
          </div>
        ) : (
          <Spinner margin='5vh 0 0 0' borderWidth='3px' />
        )}
      </div>
    );
  }

  const settings = (
    <div key='settings' className={styles.part}>
      <RoundSettings
        state={state}
        dispatch={dispatch}
        rowCount={rowCount}
        rowOptions={rowOptions}
        onRowCountChange={(count) => {
          dispatch({ type: "rowCount", rows: count });
          writePersisted("pl-row-count", count);
        }}
        isShort={short !== null}
        isChoosingTags={isChoosingTags}
        onChoosingTagsChange={setIsChoosingTags}
      />
    </div>
  );

  const result = lastRound && (
    <div key='result' className={styles.part}>
      <SectionCard>
        <div className={styles.result} role='status'>
          <div>
            <p className={styles.resultTitle}>Last round results</p>
            <p>
              {plural(lastRound.matches, "match", "matches")}
              {showMistakes && (
                <>
                  {" · "}
                  <span className={styles.mistakes}>{plural(lastRound.mistakes, "mistake", "mistakes")}</span>
                </>
              )}
            </p>
          </div>
          <button type='button' aria-label='Clear last round results' onClick={() => dispatch({ type: "clearLastRound" })}>
            <X size={20} />
          </button>
        </div>
      </SectionCard>
    </div>
  );

  const startButton = (
    <button key='start' ref={startRef} type='button' className={styles.startButton} onClick={handleStart}>
      {isGameRunning ? "Stop" : "Start"}
    </button>
  );

  const board = (
    <div key='board' className={styles.board} style={{ "--rows": rowCount } as React.CSSProperties}>
      <PairList
        numPairs={rowCount}
        isGameRunning={isGameRunning}
        refreshTrigger={state.refreshTrigger}
        pairs={playable}
        onPairSolved={handlePairSolved}
        onPairMistake={handlePairMistake}
        endlessMode={endlessMode}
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
        className={styles.round}
        data-round
        data-timed={isTimed || undefined}
        data-few-rows={rowCount <= 3 || undefined}
        style={{ "--rows": rowCount } as React.CSSProperties}
      >
        {[
          <div key='counters' className={styles.counters}>
            {isTimed && (
              <p className={styles.timer} role='timer'>
                {formatTime(state.timeRemaining)}
              </p>
            )}
            <div className={styles.statistics} aria-live='polite'>
              <div>
                <p>Matches:</p>
                <p>{state.solvedPairs}</p>
              </div>
              {showMistakes && (
                <div>
                  <p>Mistakes:</p>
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
    <div key='shortage' className={styles.part}>
      <SectionCard>
        <SectionRow>
          <div>
            <p className={styles.resultTitle}>{short.title}</p>
            <SectionNote>{short.hint}</SectionNote>
          </div>
          {short.tagsHelp && (
            <ActionButton icon={<TagIcon size={20} />} onClick={() => setIsChoosingTags(true)}>
              Choose tags
            </ActionButton>
          )}
          {short.wordsHelp && (
            <Link href='/edit' className={styles.addWords}>
              <Plus size={20} />
              Add words
            </Link>
          )}
        </SectionRow>
      </SectionCard>
    </div>
  );

  return (
    <section className={styles.page}>
      {[
        <h1 key='title'>Learn</h1>,
        // When only the tags leave too few pairs, the settings stay where they are: that's where the tags are ticked.
        ...(short
          ? [...(short.tagsHelp ? [settings, shortageCard] : [shortageCard, settings]), result]
          : [
              settings,
              <div key='refresh' className={styles.part}>
                <ActionButton icon={<RefreshCw size={20} />} onClick={() => dispatch({ type: "refresh" })}>
                  Refresh list
                </ActionButton>
              </div>,
              startButton,
              result,
              board,
            ]),
      ]}
    </section>
  );
}

export default Game;
