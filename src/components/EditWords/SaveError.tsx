"use client";
import { useEffect, useState } from "react";
import { AlertCircle } from "react-feather";

import styles from "./EditWords.module.css";

import { tr } from "@/i18n/I18n";
import Spinner from "../Spinner";

/** What the bottom row of a card has room for. The whole message is there for screen readers and under the mouse. (The
 * messages come translated from the Word Editor's store.) */
function inShort(text: string) {
  const is = (...messages: string[]) => messages.includes(text);
  if (is(tr("Failed to delete pair. Please try again."), tr("Failed to delete tag. Please try again."))) return tr("Not deleted");
  if (is(tr("Failed to update tags. Please try again."))) return tr("Tags not saved");
  if (is(tr("Your library is full. It can hold {count} pairs.", { count: 25_000 }))) return tr("Library is full");
  if (is(tr("You can't add more tags. The limit is {count}.", { count: 200 }))) return tr("{count} tags at most", { count: 200 });
  return tr("Not saved");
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
        <span role='status' aria-label={tr("Saving")} className={styles.retrying}>
          <Spinner margin='0' height='16px' width='16px' borderWidth='2px' />
        </span>
      ) : (
        onRetry && (
          <button type='button' onClick={onRetry}>
            {tr("Try again")}
          </button>
        )
      )}
    </div>
  );
}

export default SaveError;
