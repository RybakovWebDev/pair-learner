import { useEffect, useRef } from "react";

import { useAfterPress } from "./useAfterPress";

/** A press that moves further than this is a swipe (px). */
const STILL = 10;

/** Calls `cancel` when someone leaves a new card (`data-card`) that's still empty: by a click or tap anywhere else, or with
 * the Tab key. Not while its tags are being chosen, not by scrolling, and not when only the focus goes: a phone's keyboard was
 * put away, or another window came to the front, perhaps to copy a word from it. */
export function useLeaveEmpty(key: string, isEmpty: boolean, cancel: () => void) {
  const afterPress = useAfterPress();
  const latest = useRef(cancel);
  useEffect(() => {
    latest.current = cancel;
  });

  useEffect(() => {
    if (!isEmpty) return;
    const card = document.querySelector<HTMLElement>(`[data-card="${key}"]`);
    if (!card) return;
    let start: { x: number; y: number } | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const down = (e: PointerEvent) => {
      // In the section that's out of sight it waits: its owner went to make a tag for it.
      const isAway = !card.contains(e.target as Node) && !card.closest("[inert]");
      start = isAway ? { x: e.clientX, y: e.clientY } : null;
    };
    const up = (e: PointerEvent) => {
      if (start && !(Math.hypot(e.clientX - start.x, e.clientY - start.y) > STILL)) {
        timer = setTimeout(() => latest.current()); // after the click, so that nothing moves away from under it
      }
      start = null;
    };
    const swiped = () => (start = null);
    const focusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && !card.contains(next) && !card.closest("[inert]")) afterPress(() => latest.current());
    };

    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", swiped, true);
    card.addEventListener("focusout", focusOut);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", swiped, true);
      card.removeEventListener("focusout", focusOut);
    };
  }, [key, isEmpty, afterPress]);
}
