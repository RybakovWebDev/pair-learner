"use client";
import { ReactNode, useEffect, useId, useRef } from "react";
import { AnimatePresence, m } from "framer-motion";
import { AlertTriangle, Trash2, X } from "react-feather";

import styles from "./ConfirmDialog.module.css";

import Spinner from "../Spinner";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  /** What will happen. */
  children: ReactNode;
  confirmText: string;
  /** The action is running: neither button can be pressed. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before something is deleted. Escape, the backdrop and Cancel close it; the focus starts on Cancel and goes back
 * to where it was. Needs a `LazyMotion` around it. */
function ConfirmDialog(props: ConfirmDialogProps) {
  return <AnimatePresence>{props.isOpen && <OpenDialog {...props} />}</AnimatePresence>;
}

function OpenDialog({ title, children, confirmText, busy = false, onConfirm, onCancel }: ConfirmDialogProps) {
  const id = useId();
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
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={busy ? undefined : onCancel}
      />
      <m.div
        ref={dialogRef}
        className={styles.dialog}
        role='alertdialog'
        aria-modal='true'
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onKeyDown={handleKeyDown}
      >
        <AlertTriangle size={48} aria-hidden='true' />
        <h3 id={`${id}-title`}>{title}</h3>
        <div id={`${id}-text`} className={styles.text}>
          {children}
        </div>
        <div className={styles.buttons}>
          <button type='button' ref={cancelRef} onClick={onCancel} disabled={busy}>
            <X size={20} />
            Cancel
          </button>
          <button type='button' className={styles.confirm} onClick={onConfirm} disabled={busy}>
            {busy ? <Spinner margin='0' height='20px' width='20px' borderWidth='2px' /> : <Trash2 size={20} />}
            {confirmText}
          </button>
        </div>
      </m.div>
    </>
  );
}

export default ConfirmDialog;
