"use client";
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import WordCell from "../WordCell";
import Shimmer from "../Shimmer";
import styles from "./PairListColumns.module.css";

import type { Side } from "@/game/engine";
import { FADE } from "@/game/animation";

/** What a board slot should show. Built by PairList from the game state. */
export type SlotView = {
  key: string;
  word: string;
  isSelected: boolean;
  matchResult: "correct" | "incorrect" | null;
  isMatched: boolean;
  isAnimating: boolean;
  /** A right pair that hops leans the other way: chosen by chance for each answer, the same for both words. */
  mirrored?: boolean;
  /** The answer this word is part of, while there is one. */
  answerId?: string;
  /** When this word leaves the board: with its batch in endless mode, with the whole board at the end of a round. It fades
   * out until then. */
  leavesAt: number | null;
  /** A placeholder until the first board is dealt. */
  loading?: boolean;
};

interface PairListColumnsProps {
  leftColumn: SlotView[];
  rightColumn: SlotView[];
  /** Goes up with every deal. */
  dealId: number;
  /** How a new deal comes in: new buttons rise ("rise", a new round), or the buttons stay and their words change. */
  arrival: "rise" | "words";
  /** The first board is simply there. */
  isFirstDeal: boolean;
  isGameRunning: boolean;
  showSparkles?: boolean;
  emojis?: boolean;
  fastAnimations?: boolean;
  onSelectWord: (side: Side, key: string) => void;
}

interface BoardSlotProps {
  slot: SlotView;
  dealId: number;
  arrival: "rise" | "words";
  rises: boolean;
  children: (content: { current: ReactNode; previous?: ReactNode; fadesIn: boolean }) => ReactNode;
}

const contentOf = (slot: SlotView): ReactNode =>
  slot.loading ? <Shimmer /> : slot.word;

// One permanent slot on the board, holding a button. When its word is replaced, either the button stays and only the word
// changes, or a new button rises in. The game never waits for these animations, so a stalled one can't freeze it.
function BoardSlot({ slot, dealId, arrival, rises, children }: BoardSlotProps) {
  const [shown, setShown] = useState({
    buttonKey: slot.key,
    cellKey: slot.key,
    dealId,
    content: contentOf(slot),
    previous: undefined as ReactNode,
    fadesIn: false,
    rises,
  });
  if (slot.key !== shown.cellKey) {
    const keepsButton = dealId !== shown.dealId && arrival === "words";
    setShown({
      buttonKey: keepsButton ? shown.buttonKey : slot.key,
      cellKey: slot.key,
      dealId,
      content: contentOf(slot),
      previous: keepsButton ? shown.content : undefined,
      fadesIn: keepsButton,
      rises: !keepsButton,
    });
  } else if (dealId !== shown.dealId) setShown({ ...shown, dealId });

  useEffect(() => {
    if (shown.previous === undefined) return;
    const timer = setTimeout(() => setShown((now) => ({ ...now, previous: undefined })), FADE.labelOut);
    return () => clearTimeout(timer);
  }, [shown.previous, shown.cellKey]);

  // Fades to transparent by `leavesAt`, from wherever the fade is now. If a batch replacement moves `leavesAt` closer,
  // the fade speeds up. If the pair drops out of a batch (`leavesAt` back to null: the batch moved earlier than it can
  // leave), the fade pauses where it is and carries on from there when the pair gets its next batch. A new word on the
  // same button starts without a fade.
  const fadeRef = useRef<HTMLDivElement>(null);
  const fadingKey = useRef(slot.key);
  const { leavesAt, key } = slot;
  useEffect(() => {
    const el = fadeRef.current;
    if (!el?.animate) return; // jsdom (component tests) has no Web Animations
    const isNewWord = fadingKey.current !== key;
    fadingKey.current = key;
    if (leavesAt === null) {
      el.getAnimations().forEach((a) => (isNewWord ? a.cancel() : a.pause()));
      return;
    }
    const from = isNewWord ? "1" : getComputedStyle(el).opacity;
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ opacity: from }, { opacity: 0 }], {
      duration: Math.max(0, leavesAt - Date.now()),
      easing: "ease-in-out",
      fill: "forwards",
    });
  }, [leavesAt, key]);

  return (
    <div
      key={shown.buttonKey}
      className={styles.slot}
      data-rises={shown.rises || undefined}
      // Once only: moving the board within the page would play it again.
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) setShown((now) => ({ ...now, rises: false }));
        else if ((e.target as HTMLElement).hasAttribute("data-fades-in")) setShown((now) => ({ ...now, fadesIn: false }));
      }}
    >
      <div ref={fadeRef} className={styles.slot}>
        {children({ current: contentOf(slot), previous: shown.previous, fadesIn: shown.fadesIn })}
      </div>
    </div>
  );
}

function PairListColumns({
  leftColumn,
  rightColumn,
  dealId,
  arrival,
  isFirstDeal,
  isGameRunning,
  showSparkles = true,
  emojis,
  fastAnimations = false,
  onSelectWord,
}: PairListColumnsProps) {
  const speed = fastAnimations ? "fast" : "normal";
  const style = {
    "--rows": leftColumn.length,
    "--cell-in": `${FADE.cellIn[speed]}ms`,
    "--label-in": `${FADE.labelIn[speed]}ms`,
  } as CSSProperties;

  const renderColumn = (side: Side, column: SlotView[], other: SlotView[]) => (
    <ul>
      {column.map((slot, i) => (
        <li key={i}>
          <BoardSlot slot={slot} dealId={dealId} arrival={arrival} rises={!isFirstDeal}>
            {({ current, previous, fadesIn }) => (
              <WordCell
                isSelected={slot.isSelected}
                completesPair={other.some((word) => word.isSelected)}
                matchResult={slot.matchResult}
                isMatched={slot.isMatched}
                isAnimating={slot.isAnimating}
                isGameRunning={isGameRunning}
                callback={() => onSelectWord(side, slot.key)}
                enableSparkles={showSparkles}
                mirrored={slot.mirrored}
                answerId={slot.answerId}
                fast={fastAnimations}
                isEmoji={emojis}
                wordKey={slot.key}
                previous={previous}
                fadesIn={fadesIn}
              >
                {current}
              </WordCell>
            )}
          </BoardSlot>
        </li>
      ))}
    </ul>
  );

  return (
    <section className={styles.board} style={style}>
      {renderColumn("left", leftColumn, rightColumn)}
      {renderColumn("right", rightColumn, leftColumn)}
    </section>
  );
}

export default PairListColumns;
