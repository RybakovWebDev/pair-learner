"use client";
import { useEffect, useState } from "react";
import { AlertCircle } from "react-feather";

import styles from "./EditWords.module.css";

import Spinner from "../Spinner";

/** What the bottom row of a card has room for. The whole message is there for screen readers and under the mouse. */
function inShort(text: string) {
  if (text.startsWith("Failed to delete")) return "Not deleted";
  if (text.startsWith("Failed to update tags")) return "Tags not saved";
  if (text.startsWith("Your library is full")) return "Library is full";
  if (text.startsWith("You can't add more tags")) return "200 tags at most";
  return "Not saved";
}

interface SaveErrorProps {
  text: string;
  isRetrying?: boolean;
  /** Left out when trying again makes no sense. */
  onRetry?: () => void;
}

/** A request that failed, in the bottom row of its card: a card mustn't grow with it, as its whole row would. */
function SaveError({ text, isRetrying = false, onRetry }: SaveErrorProps) {
  // Offline a try fails at once. The spinner still stays long enough to be seen.
  const [spins, setSpins] = useState(isRetrying);
  if (isRetrying && !spins) setSpins(true);
  useEffect(() => {
    if (!spins || isRetrying) return;
    const timer = setTimeout(() => setSpins(false), 500);
    return () => clearTimeout(timer);
  }, [spins, isRetrying]);

  return (
    <div className={styles.saveError} title={text}>
      <span role='alert' className={styles.hidden}>
        {text}
      </span>
      <span className={styles.error} aria-hidden='true'>
        <AlertCircle size={15} />
        {inShort(text)}
      </span>
      {spins ? (
        <span role='status' aria-label='Saving' className={styles.retrying}>
          <Spinner margin='0' height='16px' width='16px' borderWidth='2px' />
        </span>
      ) : (
        onRetry && (
          <button type='button' onClick={onRetry}>
            Try again
          </button>
        )
      )}
    </div>
  );
}

export default SaveError;
