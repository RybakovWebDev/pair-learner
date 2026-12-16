"use client";
import { CSSProperties, ReactNode, useEffect, useState } from "react";
import { Check, X } from "react-feather";

import styles from "./WordCell.module.css";
import Sparkles from "../Sparkles";

import { usePress } from "@/hooks/usePress";

interface WordCellProps {
  isSelected?: boolean;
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
function fontSize(word: ReactNode) {
  const longest = typeof word === "string" ? Math.max(...word.split(/\s+/).map((part) => part.length)) : 0;
  return longest <= 16 ? 15 : longest <= 18 ? 13.5 : 12;
}

/** One word button on the board. */
function WordCell({
  isSelected = false,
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
  // A press takes the selected colour straight away, unless it's the one that unselects the word.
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
        data-pressed={isPressed && (canPress || isAnimating) ? (unselects ? "unselects" : "selects") : undefined}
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
            style={{ fontSize: isEmoji ? undefined : fontSize(previous) }}
            data-emoji={isEmoji || undefined}
            aria-hidden='true'
          >
            {previous}
          </span>
        )}
        <span
          key={`word-${wordKey}`}
          className={styles.label}
          style={{ fontSize: isEmoji ? undefined : fontSize(children) } as CSSProperties}
          data-emoji={isEmoji || undefined}
          data-fades-in={fadesIn || undefined}
        >
          {children}
        </span>
        {/* Right and wrong by shape as well as colour. */}
        {isAnimating && matchResult && (
          <span className={styles.result} aria-hidden='true'>
            {matchResult === "correct" ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
          </span>
        )}
      </button>
    </Sparkles>
  );
}

export default WordCell;
