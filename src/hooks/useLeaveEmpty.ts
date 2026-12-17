import { useEffect, useRef } from "react";

import { onPressOutside } from "./pressOutside";
import { useAfterPress } from "./useAfterPress";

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
    // In the section that's out of sight it waits: its owner went to make a tag for it.
    const isAway = () => !!card.closest("[inert]");
    const stop = onPressOutside(card, () => latest.current(), isAway);
    const focusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null;
      if (next && !card.contains(next) && !isAway()) afterPress(() => latest.current());
    };

    card.addEventListener("focusout", focusOut);
    return () => {
      stop();
      card.removeEventListener("focusout", focusOut);
    };
  }, [key, isEmpty, afterPress]);
}
