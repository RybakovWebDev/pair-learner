"use client";
import { ReactNode, useEffect, useState } from "react";
import { AnimatePresence, m } from "framer-motion";
import { X } from "react-feather";

import styles from "./Corner.module.css";

import Key from "../Key";
import Spinner from "../Spinner";
import type { KeyMode } from "./useCardKeys";

import { msg } from "@/i18n/translate";
import type { Undo, WordEditorStore } from "@/editor/wordEditorStore";
import { useI18n } from "@/i18n/I18n";

/** How long a deletion can be undone, and how long at least after the mouse or the focus leaves the message. */
const UNDO_TIME = 10_000;
const TIME_AFTER_HOLD = 4_000;

const KEYS: Record<KeyMode, [keys: string[], what: string][]> = {
  card: [
    [["←", "→"], msg("Previous, next")],
    [[msg("Enter")], msg("Edit")],
    [["T"], msg("Tags")],
    [["D"], msg("Delete")],
    [["N"], msg("New")],
    [[msg("Esc")], msg("Leave")],
  ],
  typing: [
    [[msg("Enter")], msg("Next, then save")],
    [[msg("Esc")], msg("Undo typing")],
  ],
  tags: [
    [["↑", "↓"], msg("Move")],
    [[msg("Space")], msg("Select tag")],
    [[msg("Esc")], msg("Done")],
  ],
  deleting: [
    [[msg("Enter")], msg("Delete")],
    [[msg("Esc")], msg("Keep")],
  ],
};

interface CornerProps {
  store: WordEditorStore;
  undos: Undo[];
  /** What the keys do, while the cards are worked through with the keyboard. */
  mode: KeyMode | null;
  /** The cards have tags of their own (pairs do, tags don't). */
  hasTags: boolean;
}

/** The corner of the screen: deletions that can be undone, and the keys while the keyboard is being used. */
function Corner({ store, undos, mode, hasTags }: CornerProps) {
  const { t } = useI18n();
  return (
    <div className={styles.corner} data-corner>
      <div role='status' className={styles.toasts}>
        <AnimatePresence>
          {undos.map((undo) => (
            <Toast key={undo.id} undo={undo} onUndo={() => store.undo(undo.id)} onDismiss={() => store.dismissUndo(undo.id)} />
          ))}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {mode && (
          <Box key='keys' className={styles.keys}>
            <dl>
              {KEYS[mode]
                .filter(([, what]) => hasTags || what !== "Tags")
                .map(([keys, what]) => (
                  <div key={what}>
                    <dt>
                      {keys.map((key) => (
                        <Key key={key}>{t(key)}</Key>
                      ))}
                    </dt>
                    <dd>{t(what)}</dd>
                  </div>
                ))}
            </dl>
          </Box>
        )}
      </AnimatePresence>
    </div>
  );
}

const Box = ({ className, children, ...props }: { className: string; children: ReactNode }) => (
  <m.div
    layout='position'
    className={`${styles.box} ${className}`}
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0, transition: { duration: 0.2 } }}
    exit={{ opacity: 0, transition: { duration: 0.12 } }}
    {...props}
  >
    {children}
  </m.div>
);

function Toast({ undo, onUndo, onDismiss }: { undo: Undo; onUndo: () => void; onDismiss: () => void }) {
  const { t } = useI18n();
  const [isHeld, setIsHeld] = useState(false);
  const [time, setTime] = useState(UNDO_TIME);
  const stays = isHeld || undo.status !== "ready";

  useEffect(() => {
    if (stays) return;
    const timer = setTimeout(onDismiss, time);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new function with every draw must not start the time again
  }, [stays, time]);

  const hold = () => setIsHeld(true);
  const release = () => {
    setIsHeld(false);
    setTime(TIME_AFTER_HOLD);
  };

  return (
    <m.div
      layout='position'
      data-toast
      className={`${styles.box} ${styles.toast}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.2 } }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      onPointerEnter={hold}
      onPointerLeave={release}
      onFocus={hold}
      onBlur={release}
    >
      <p>{undo.status === "failed" ? t("Couldn't undo it. {what}", { what: undo.text }) : undo.text}</p>
      <button type='button' className={styles.undo} onClick={onUndo} disabled={undo.status === "busy"}>
        {undo.status === "busy" ? <Spinner margin='0' height='18px' width='18px' borderWidth='2px' /> : undo.status === "failed" ? t("Try again") : t("Undo")}
      </button>
      <button type='button' className={styles.close} aria-label={t("Close")} onClick={onDismiss}>
        <X size={16} />
      </button>
    </m.div>
  );
}

export default Corner;
