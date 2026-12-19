"use client";
import { ReactNode, useEffect, useId, useRef } from "react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";

import styles from "./ConfirmDialog.module.css";

import Spinner from "../Spinner";
import { useI18n } from "@/i18n/I18n";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  /** What will happen. */
  children: ReactNode;
  confirmText: string;
  /** The action is running: neither button can be pressed. */
  busy?: boolean;
  /** The confirm button is red, for something that deletes. Off for one that only starts something. */
  isDanger?: boolean;
  /** For a longer text: wider on a laptop (from 680px), the same on a phone. */
  isWide?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before something is deleted. Escape, the backdrop and Cancel close it; the focus starts on Cancel and goes back
 * to where it was. Needs a `LazyMotion` around it. */
function ConfirmDialog(props: ConfirmDialogProps) {
  return <AnimatePresence>{props.isOpen && <OpenDialog {...props} />}</AnimatePresence>;
}

function OpenDialog({ title, children, confirmText, busy = false, isDanger = true, isWide = false, onConfirm, onCancel }: ConfirmDialogProps) {
  const { t } = useI18n();
  const id = useId();
  const isStill = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => before?.focus?.();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !busy) onCancel();
    if (e.key !== "Tab") return;
    // Tab stays inside the dialog.
    const buttons = [...(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), a[href]") ?? [])];
    const edge = e.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement === edge) {
      e.preventDefault();
      (e.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
    }
  };

  return (
    <>
      <m.div
        className={styles.backdrop}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.2 } }}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        onClick={busy ? undefined : onCancel}
      />
      <m.div
        ref={dialogRef}
        className={styles.dialog}
        data-wide={isWide || undefined}
        role='alertdialog'
        aria-modal='true'
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        // `transform` instead of `scale`: see Auth.tsx.
        initial={{ opacity: 0, transform: isStill ? "none" : "scale(0.96)" }}
        animate={{ opacity: 1, transform: isStill ? "none" : "scale(1)", transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
        exit={{ opacity: 0, transform: isStill ? "none" : "scale(0.98)", transition: { duration: 0.15 } }}
        onKeyDown={handleKeyDown}
      >
        <h3 id={`${id}-title`}>{title}</h3>
        <div id={`${id}-text`} className={styles.text}>
          {children}
        </div>
        <div className={styles.buttons}>
          <button type='button' ref={cancelRef} onClick={onCancel} disabled={busy}>
            {t("Cancel")}
          </button>
          <button type='button' className={isDanger ? styles.confirm : undefined} onClick={onConfirm} disabled={busy}>
            {busy && <Spinner margin='0' height='20px' width='20px' borderWidth='2px' />}
            {confirmText}
          </button>
        </div>
      </m.div>
    </>
  );
}

export default ConfirmDialog;
