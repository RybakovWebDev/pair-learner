"use client";
import { useMemo, useState } from "react";

import styles from "./PairList.module.css";

import PairListColumns, { type SlotView } from "../PairListColumns";

import { Pair } from "@/constants";
import { useGameBoard } from "@/hooks/useGameBoard";
import { leavesAt, type BoardState, type Resolution, type Side } from "@/game/engine";
import { useI18n } from "@/i18n/I18n";

interface PairListProps {
  numPairs?: number;
  isGameRunning: boolean;
  refreshTrigger?: number;
  emojis?: boolean;
  showSparkles?: boolean;
  endlessMode: boolean;
  mixColumns?: boolean;
  fastAnimations?: boolean;
  /** Endless mode: new pairs come sooner when few are left. */
  fasterRefills?: boolean;
  /** Null while they're loading: the board then shows placeholders. */
  pairs: Pair[] | null;
  onPairSolved?: () => void;
  onPairMistake?: () => void;
}

/** By chance, but the same for both words of an answer and every time it's drawn: from the answer itself. */
function leansOtherWay(res: Resolution) {
  let hash = res.startedAt;
  for (const c of res.leftKey + res.rightKey) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
  return (hash & 1) === 1;
}

function slotViews(state: BoardState, side: Side): SlotView[] {
  return state[side].map((cell) => {
    const res = state.resolutions.find((r) => r.leftKey === cell.key || r.rightKey === cell.key);
    const resolving = res !== undefined;
    return {
      key: cell.key,
      word: cell.word,
      isSelected: state.selected[side] === cell.key,
      matchResult: res ? (res.correct ? "correct" : "incorrect") : null,
      isMatched: cell.matched,
      isAnimating: resolving,
      mirrored: res ? leansOtherWay(res) : false,
      answerId: res && `${res.leftKey} ${res.rightKey} ${res.startedAt}`,
      leavesAt: leavesAt(state, cell) ?? state.nextRoundAt,
    };
  });
}

/** Placeholders in the shape of the board, until the first deal (the homepage renders them on the server). */
function loadingViews(side: Side, rows: number): SlotView[] {
  return Array.from({ length: rows }, (_, i) => ({
    key: `loading-${side}-${i}`,
    word: "",
    isSelected: false,
    matchResult: null,
    isMatched: false,
    isAnimating: false,
    leavesAt: null,
    loading: true,
  }));
}

function PairList({
  numPairs = 5,
  isGameRunning,
  refreshTrigger,
  emojis,
  showSparkles = true,
  endlessMode,
  mixColumns = false,
  fastAnimations = false,
  fasterRefills = false,
  pairs,
  onPairSolved,
  onPairMistake,
}: PairListProps) {
  const { t } = useI18n();
  const { state, selectWord } = useGameBoard({
    pairs,
    numPairs,
    isGameRunning,
    endlessMode,
    mixColumns,
    fastAnimations,
    fasterRefills,
    refreshTrigger,
    onPairSolved,
    onPairMistake,
  });

  const left = useMemo(() => (state ? slotViews(state, "left") : loadingViews("left", numPairs)), [state, numPairs]);
  const right = useMemo(() => (state ? slotViews(state, "right") : loadingViews("right", numPairs)), [state, numPairs]);

  // After a finished round, whose words have all faded out, new buttons come in. After anything else (Refresh, Stop, a
  // changed setting) the buttons stay and only their words change.
  const [last, setLast] = useState({ state, firstDealId: state?.dealId ?? null, arrival: "words" as "rise" | "words" });
  if (state !== last.state) {
    const isNewDeal = state?.dealId !== last.state?.dealId;
    const roundEnded = last.state?.nextRoundAt != null;
    setLast({
      state,
      firstDealId: last.firstDealId ?? state?.dealId ?? null,
      arrival: isNewDeal ? (roundEnded ? "rise" : "words") : last.arrival,
    });
  }

  if (left.length === 0) {
    return <p className={styles.message}>{t("Not enough pairs available. Please add more pairs or adjust your settings.")}</p>;
  }

  return (
    <PairListColumns
      leftColumn={left}
      rightColumn={right}
      dealId={state?.dealId ?? 0}
      arrival={last.arrival}
      isFirstDeal={!state || state.dealId === (last.firstDealId ?? state.dealId)}
      isGameRunning={isGameRunning}
      showSparkles={showSparkles}
      emojis={emojis}
      fastAnimations={fastAnimations}
      onSelectWord={selectWord}
    />
  );
}

export default PairList;
