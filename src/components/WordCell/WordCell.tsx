"use client";
import { CSSProperties, ReactNode, useEffect, useState } from "react";

import styles from "./WordCell.module.css";
import Sparkles from "../Sparkles";

import { usePress } from "@/hooks/usePress";

interface WordCellProps {
  isSelected?: boolean;
  /** A word is selected in the other column: picking this one makes a pair. */
  completesPair?: boolean;
  matchResult: "correct" | "incorrect" | null;
  isMatched: boolean;
  isAnimating: boolean;
  isGameRunning: boolean;
  callback?: () => void;
  isEmoji?: boolean;
  enableSparkles?: boolean;
  /** The word this one replaces on the same button: it fades out, then this one fades in. */
  previous?: ReactNode;
  /** Changes with the word, so that each new one on the same button fades in from the start. */
  wordKey?: string;
  /** Fades this word in (after `previous`, or a loading spinner). */
  fadesIn?: boolean;
  children: ReactNode;
}

/** 15px, down to 12 for a word too long to stay on one line. Anything longer wraps, and its row grows. */
function size(word: ReactNode) {
  const longest = typeof word === "string" ? Math.max(...word.split(/\s+/).map((part) => part.length)) : 0;
  return longest <= 16 ? 15 : longest <= 18 ? 13.5 : 12;
}

/** On a board that may have emojis, the ones that are shown large. Looked at for each word: the demo changes from emojis to
 * words, and an emoji that's fading out must keep its size. */
const isPicture = (word: ReactNode) => typeof word === "string" && /\p{Extended_Pictographic}/u.test(word);

/** One word button on the board. */
function WordCell({
  isSelected = false,
  completesPair = false,
  matchResult,
  isMatched,
  isAnimating,
  isGameRunning,
  callback,
  isEmoji,
  enableSparkles = true,
  previous,
  wordKey,
  fadesIn = false,
  children,
}: WordCellProps) {
  const { isPressed, handlers } = usePress();
  // A press takes the selected colour straight away, unless it's the one that unselects the word, or makes a pair: that
  // word goes straight to right or wrong, and would flash in the selected colour on its way to red.
  const [unselects, setUnselects] = useState(false);
  const [showSparkles, setShowSparkles] = useState(false);

  const isCorrect = isAnimating && matchResult === "correct";
  const [wasCorrect, setWasCorrect] = useState(isCorrect);
  if (isCorrect !== wasCorrect) {
    setWasCorrect(isCorrect);
    if (isCorrect && enableSparkles) setShowSparkles(true);
  }
  useEffect(() => {
    if (!showSparkles) return;
    const timer = setTimeout(() => setShowSparkles(false), 1000);
    return () => clearTimeout(timer);
  }, [showSparkles]);

  const canPress = isGameRunning && !isMatched && !isAnimating;
  const look = isAnimating && matchResult ? matchResult : isSelected ? "selected" : undefined;

  return (
    <Sparkles isActive={showSparkles}>
      <button
        type='button'
        className={styles.cell}
        style={{ pointerEvents: isGameRunning ? "auto" : "none" }}
        data-look={look}
        data-state={isMatched ? "matched" : isGameRunning ? undefined : "idle"}
        data-pressed={isPressed && (canPress || isAnimating) ? (unselects ? "unselects" : completesPair ? "completes" : "selects") : undefined}
        {...handlers}
        onPointerDown={(e) => {
          if (!canPress) return;
          setUnselects(isSelected);
          handlers.onPointerDown(e);
        }}
        onClick={callback}
        aria-pressed={isSelected}
        aria-disabled={!isGameRunning || isMatched}
        aria-label={`${typeof children === "string" ? children : "Loading"} ${isMatched ? "matched" : ""} ${isSelected ? "selected" : ""}`}
      >
        {previous !== undefined && (
          <span
            key={`previous-${wordKey}`}
            className={`${styles.label} ${styles.previous}`}
            style={{ "--size": isEmoji && isPicture(previous) ? undefined : size(previous) } as CSSProperties}
            data-emoji={(isEmoji && isPicture(previous)) || undefined}
            aria-hidden='true'
          >
            {previous}
          </span>
        )}
        <span
          key={`word-${wordKey}`}
          className={styles.label}
          style={{ "--size": isEmoji && isPicture(children) ? undefined : size(children) } as CSSProperties}
          data-emoji={(isEmoji && isPicture(children)) || undefined}
          data-fades-in={fadesIn || undefined}
          data-text
        >
          {children}
        </span>
      </button>
    </Sparkles>
  );
}

export default WordCell;
