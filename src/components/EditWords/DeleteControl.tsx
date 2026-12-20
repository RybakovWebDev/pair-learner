"use client";
import { useEffect, useRef, useState } from "react";
import { Trash2, X } from "react-feather";

import styles from "./DeleteControl.module.css";

import { onPressOutside } from "@/hooks/pressOutside";
import { useI18n } from "@/i18n/I18n";

interface DeleteControlProps {
  /** What it deletes, for a screen reader: the pair's words or the tag's name. Empty words are left out. */
  what: string[];
  isAsking: boolean;
  onAsk: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/** The Delete button of a card. Pressing it doesn't delete yet: the button pulls apart into Cancel and Delete, like one
 * drop becoming two. Cancel stays under the pointer, so a double click does no harm. A press anywhere else
 * is Cancel too.
 *
 * The drops are blurred together and cut off at half strength (`#drops`, in `DropFilter`), which joins them with a neck
 * while they're close. That picture has soft edges, so it only shows while they move; at rest there are plain buttons.
 *
 * The word "Delete" is apart from its button: it travels inside the second drop, while the button is in its final place at
 * once, away from the first press. */
function DeleteControl({ what, isAsking, onAsk, onConfirm, onCancel }: DeleteControlProps) {
  const { t } = useI18n();
  const named = (action: string) => [action, ...what.filter((word) => word.trim())].join(", ");
  const [wasAsking, setWasAsking] = useState(isAsking);
  const [isMoving, setIsMoving] = useState(false);
  // The mouse is still where it clicked. Its colours would come back just as the buttons have settled, so they wait until it
  // comes to a button again.
  const [isCalm, setIsCalm] = useState(false);
  if (isAsking !== wasAsking) {
    setWasAsking(isAsking);
    setIsMoving(true);
  }
  useEffect(() => {
    if (!isMoving) return;
    const timer = setTimeout(() => setIsMoving(false), isAsking ? 320 : 180);
    return () => clearTimeout(timer);
  }, [isMoving, isAsking]);

  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isAsking && ref.current) return onPressOutside(ref.current, onCancel);
  }, [isAsking, onCancel]);

  const press = () => {
    setIsCalm(true);
    if (isAsking) onCancel();
    else onAsk();
  };
  const stir = () => setIsCalm(false);

  return (
    <div
      ref={ref}
      className={styles.control}
      data-asking={isAsking || undefined}
      data-moving={isMoving || undefined}
      data-calm={isCalm || undefined}
    >
      <div className={styles.drops} aria-hidden='true'>
        {["outline", "face"].map((layer) => (
          <div key={layer} className={styles.layer} data-layer={layer}>
            <span />
            <span />
          </div>
        ))}
      </div>
      <button
        type='button'
        aria-label={named(isAsking ? t("Cancel delete") : t("Delete"))}
        onClick={press}
        onPointerEnter={stir}
        data-shortcut='delete'
      >
        <Trash2 size={17} />
        <X size={18} />
      </button>
      {isAsking && (
        <button
          type='button'
          aria-label={named(t("Confirm delete"))}
          className={styles.confirm}
          onClick={onConfirm}
          onPointerEnter={stir}
        />
      )}
      <span className={styles.word} aria-hidden='true'>
        {t("Delete")}
      </span>
    </div>
  );
}

/** The filter the drops use, once on the page: a blur, then everything less than half covered disappears. */
export const DropFilter = () => (
  <svg width='0' height='0' style={{ position: "absolute" }} aria-hidden='true'>
    <filter id='drops' x='-10%' y='-50%' width='120%' height='200%' colorInterpolationFilters='sRGB'>
      <feGaussianBlur stdDeviation='4' />
      <feColorMatrix values='1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 30 -14.5' />
    </filter>
  </svg>
);

export default DeleteControl;
