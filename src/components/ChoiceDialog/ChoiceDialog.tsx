"use client";
import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, m, useReducedMotion } from "framer-motion";

import base from "../ConfirmDialog/ConfirmDialog.module.css";
import styles from "./ChoiceDialog.module.css";

import Spinner from "../Spinner";
import { useI18n } from "@/i18n/I18n";

const loadFeatures = () => import("../../features").then((res) => res.default);

export interface Choice {
  key: string;
  title: string;
  detail: string;
  icon: ReactNode;
  /** Red, for a choice that deletes something (the app's `isDestructive`). */
  isDestructive?: boolean;
  /** Asks once more before it's done, as the app does for a choice that deletes. */
  confirm?: { title: string; message: string; confirmText: string };
}

/** A line of the counts at the top: where, and how much ("In this browser" / "364 word pairs"). */
export interface Count {
  label: string;
  value: string;
}

interface ChoiceDialogProps {
  isOpen: boolean;
  title: string;
  message?: string;
  /** Shown one per line, above the choices and again when asked once more. */
  counts?: Count[];
  choices: Choice[];
  /** The way out. */
  cancel: { title: string };
  /** A choice is being carried out: nothing can be pressed. */
  busy?: boolean;
  /** Why the last choice didn't work. */
  error?: string | null;
  onChoose: (key: string) => void;
  onCancel: () => void;
}

/** A question whose answers decide what happens to someone's words (the app's `ChoiceList`): each answer a large button
 * with an icon and a sentence on what it does, red for one that deletes, and below them a plain Cancel. Escape and the backdrop also mean the way out. */
function ChoiceDialog(props: ChoiceDialogProps) {
  return (
    <LazyMotion features={loadFeatures}>
      <AnimatePresence>{props.isOpen && <OpenDialog {...props} />}</AnimatePresence>
    </LazyMotion>
  );
}

function OpenDialog({ title, message, counts, choices, cancel, busy = false, error, onChoose, onCancel }: ChoiceDialogProps) {
  const { t } = useI18n();
  const id = useId();
  const isStill = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [confirming, setConfirming] = useState<Choice | null>(null);
  // An error is about the step it happened on: going to another step hides it.
  const [errorStep, setErrorStep] = useState<string | null>(null);
  const step = confirming?.key ?? "";
  const [lastError, setLastError] = useState(error);
  if (error !== lastError) {
    setLastError(error);
    setErrorStep(error ? step : null);
  }
  const shownError = error && errorStep === step ? error : null;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
    return () => before?.focus?.();
  }, []);
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, [confirming]);

  const back = () => (confirming ? setConfirming(null) : onCancel());
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !busy) back();
    if (e.key !== "Tab") return;
    const buttons = [...(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    const edge = e.shiftKey ? buttons[0] : buttons.at(-1);
    if (document.activeElement === edge) {
      e.preventDefault();
      (e.shiftKey ? buttons.at(-1) : buttons[0])?.focus();
    }
  };
  const choose = (choice: Choice) => (choice.confirm && !confirming ? setConfirming(choice) : onChoose(choice.key));

  const countLines = counts?.length ? (
    <dl className={styles.counts}>
      {counts.map((count) => (
        <div key={count.label}>
          <dt>{count.label}</dt>
          <dd>{count.value}</dd>
        </div>
      ))}
    </dl>
  ) : null;

  return (
    <>
      <m.div
        className={base.backdrop}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: 0.2 } }}
        exit={{ opacity: 0, transition: { duration: 0.15 } }}
        onClick={busy ? undefined : back}
      />
      <m.div
        ref={dialogRef}
        className={`${base.dialog} ${styles.dialog}`}
        role='alertdialog'
        aria-modal='true'
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-text`}
        initial={{ opacity: 0, transform: isStill ? "none" : "scale(0.96)" }}
        animate={{ opacity: 1, transform: isStill ? "none" : "scale(1)", transition: { duration: 0.2, ease: [0.32, 0.72, 0, 1] } }}
        exit={{ opacity: 0, transform: isStill ? "none" : "scale(0.98)", transition: { duration: 0.15 } }}
        onKeyDown={handleKeyDown}
      >
        {confirming?.confirm ? (
          <>
            <h3 id={`${id}-title`} className={styles.heading}>
              {confirming.confirm.title}
            </h3>
            <div id={`${id}-text`} className={base.text}>
              {countLines}
              <p>{confirming.confirm.message}</p>
            </div>
            <div className={base.buttons}>
              <button type='button' onClick={() => setConfirming(null)} disabled={busy}>
                {t("Cancel")}
              </button>
              <button type='button' className={base.confirm} onClick={() => onChoose(confirming.key)} disabled={busy}>
                {busy && <Spinner margin='0' height='20px' width='20px' borderWidth='2px' />}
                {confirming.confirm.confirmText}
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 id={`${id}-title`} className={styles.heading}>
              {title}
            </h3>
            <div id={`${id}-text`} className={base.text}>
              {countLines}
              {message && <p>{message}</p>}
            </div>
            <div className={styles.choices}>
              {/* Named by its title; what it does is its description. */}
              {choices.map((choice, i) => (
                <button
                  key={choice.key}
                  type='button'
                  className={styles.choice}
                  data-destructive={choice.isDestructive || undefined}
                  onClick={() => choose(choice)}
                  disabled={busy}
                  aria-labelledby={`${id}-${i}-title`}
                  aria-describedby={`${id}-${i}-detail`}
                >
                  <span className={styles.icon} aria-hidden='true'>
                    {choice.icon}
                  </span>
                  <span className={styles.words}>
                    <span id={`${id}-${i}-title`} className={styles.title}>
                      {choice.title}
                    </span>
                    <span id={`${id}-${i}-detail`} className={styles.detail}>
                      {choice.detail}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className={styles.cancel}>
              <button type='button' onClick={onCancel} disabled={busy}>
                {cancel.title}
              </button>
            </div>
          </>
        )}
        {(busy && !confirming) || shownError ? (
          <div aria-live='polite' className={styles.status}>
            {busy && !confirming && <Spinner margin='0' height='26px' width='26px' borderWidth='3px' />}
            {!busy && shownError && <p className={styles.error}>{shownError}</p>}
          </div>
        ) : (
          <div aria-live='polite' />
        )}
      </m.div>
    </>
  );
}

export default ChoiceDialog;
