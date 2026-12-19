"use client";
import { ReactNode, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, LazyMotion, m } from "framer-motion";
import { X } from "react-feather";

import styles from "./Sheet.module.css";

import { useHydrated } from "@/hooks/useHydrated";
import { useI18n } from "@/i18n/I18n";

const loadFeatures = () => import("../../features").then((res) => res.default);

// The sign-in panel's movement (`Auth.tsx`): a sheet slides up from the edge of a phone, a window grows a little in place.
const EASE_OUT = [0.32, 0.72, 0, 1] as const;
const SHEET_IN = 0.5;
const SHEET_OUT = 0.32;

interface SheetProps {
  isOpen: boolean;
  title: string;
  /** Something is being saved: it can't be closed, and nothing in it can be pressed. */
  busy?: boolean;
  /** Stays at the bottom, under what scrolls. */
  footer?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** A panel over the page for something with several steps (the app's sheets): a sheet from the bottom on a phone, a
 * window on a wider screen, with its title, a Close button, and a part that scrolls. Escape and the shade close it. */
function Sheet(props: SheetProps) {
  const canPortal = useHydrated(); // the server has no document
  if (!canPortal) return null;
  return createPortal(
    <LazyMotion features={loadFeatures}>
      <AnimatePresence>{props.isOpen && <OpenSheet key='sheet' {...props} />}</AnimatePresence>
    </LazyMotion>,
    document.body,
  );
}

function OpenSheet({ title, busy = false, footer, onClose, children }: SheetProps) {
  const { t } = useI18n();
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const [isWindow] = useState(() => window.matchMedia("(min-width: 680px)").matches);
  const [isStill] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    // Into the panel, not into a field (that would open a phone's keyboard), and back when it closes. Without scrolling:
    // the sheet is still below the screen, and Safari would scroll it into view while it slides up.
    const before = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    return () => before?.focus?.({ preventScroll: true });
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    // A question asked from here (a dialog of its own, outside this panel) takes its own keys.
    if (e.key === "Escape" && !busy && !e.defaultPrevented) {
      e.stopPropagation();
      onClose();
    }
    if (e.key !== "Tab") return;
    const stops = [
      ...(panelRef.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), a[href], select:not(:disabled), textarea:not(:disabled), input:not(:disabled):not([hidden])",
      ) ?? []),
    ].filter((el) => el.offsetParent !== null);
    const edge = e.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement === edge || document.activeElement === panelRef.current) {
      e.preventDefault();
      (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
    }
  };

  return (
    <>
      {/* Not around the panel: on an iPhone a sheet that moves inside something fading is drawn again on every frame. */}
      <m.div
        className={styles.backdrop}
        onClick={busy ? undefined : onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: isWindow ? 0.2 : SHEET_IN } }}
        exit={{ opacity: 0, transition: { duration: isWindow ? 0.15 : SHEET_OUT } }}
      />
      <m.div
        ref={panelRef}
        className={styles.panel}
        tabIndex={-1}
        role='dialog'
        aria-modal='true'
        aria-labelledby={`${id}-title`}
        aria-busy={busy || undefined}
        // As one `transform`, never to "none": see Auth.tsx.
        initial={{ transform: isStill ? "none" : isWindow ? "scale(0.96)" : "translateY(100%)", opacity: isWindow && !isStill ? 0 : 1 }}
        animate={{
          transform: isStill ? "none" : isWindow ? "scale(1)" : "translateY(0%)",
          opacity: 1,
          transition: { duration: isWindow ? 0.2 : SHEET_IN, ease: EASE_OUT },
        }}
        exit={{
          transform: isStill ? "none" : isWindow ? "scale(0.98)" : "translateY(100%)",
          opacity: isWindow ? 0 : 1,
          transition: { duration: isWindow ? 0.15 : SHEET_OUT, ease: EASE_OUT },
        }}
        onKeyDown={handleKeyDown}
      >
        <div className={styles.top}>
          <h2 id={`${id}-title`}>{title}</h2>
          <button type='button' className={styles.close} onClick={onClose} disabled={busy} aria-label={t("Close")}>
            <X size={22} />
          </button>
        </div>
        <div className={styles.content} inert={busy}>
          {children}
        </div>
        {footer && (
          <div className={styles.footer} inert={busy}>
            {footer}
          </div>
        )}
      </m.div>
    </>
  );
}

export default Sheet;
