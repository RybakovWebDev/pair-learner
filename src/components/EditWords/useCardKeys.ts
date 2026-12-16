import { RefObject, useCallback, useEffect, useRef, useState } from "react";

import type { WordEditorStore } from "@/editor/wordEditorStore";
import { hasModifier, isTyping, keyName } from "@/utils/keyboard";

/** What the keys do right now, for the hints in the corner. */
export type KeyMode = "card" | "typing" | "tags" | "deleting";

/** Working through the cards with the keyboard. J / K or the arrows put a highlight on a card, which then has the focus;
 * Enter goes into its first field, T opens its tags, D deletes. Nothing here saves or deletes by itself: the keys press the
 * card's own buttons, so the same rules hold as with a mouse.
 *
 * The cards are read from the page (`data-card`), in the order they show in, so the same code serves pairs and tags, one
 * column or three. */
export function useCardKeys(store: WordEditorStore, sectionRef: RefObject<HTMLElement | null>) {
  const [current, setCurrent] = useState<string | null>(null);
  const [mode, setMode] = useState<KeyMode>("card");
  const currentRef = useRef(current);

  const highlight = useCallback((key: string | null) => {
    currentRef.current = key;
    setCurrent(key);
    setMode("card");
  }, []);

  useEffect(() => {
    const section = () => sectionRef.current;
    const cards = () => [...(section()?.querySelectorAll<HTMLElement>("[data-card]") ?? [])];
    const cardOf = (key: string | null) => cards().find((card) => card.dataset.card === key);
    const press = (selector: string, within: ParentNode | null | undefined = section()) => {
      const button = within?.querySelector<HTMLButtonElement>(selector);
      if (!button || button.disabled) return false;
      button.click();
      return true;
    };
    const go = (card: HTMLElement | undefined) => {
      if (!card) return;
      highlight(card.dataset.card!);
      card.focus({ preventScroll: true });
      card.scrollIntoView({ block: "nearest" }); // at once: someone using keys is in a hurry
    };
    const move = (step: number) => {
      const all = cards();
      const index = all.findIndex((card) => card.dataset.card === currentRef.current);
      if (index === -1) return go(all[0]);
      const next = Math.max(0, index + step);
      if (next >= all.length - 1) press("[data-shortcut='more']");
      if (next < all.length || all.length - 1 - index < Math.abs(step)) go(all[Math.min(next, all.length - 1)]);
    };
    const columns = () => {
      const all = cards();
      const top = all[0]?.offsetTop;
      const inFirstRow = all.findIndex((card) => card.offsetTop !== top);
      return inFirstRow === -1 ? all.length : inFirstRow;
    };
    const isDeleting = () => {
      const { confirmingPair, confirmingTag } = store.getState();
      return currentRef.current !== null && [confirmingPair, confirmingTag].includes(currentRef.current);
    };
    /** The card that takes the place of the current one. */
    const neighbour = () => {
      const all = cards();
      const index = all.findIndex((card) => card.dataset.card === currentRef.current);
      return all[index + 1] ?? all[index - 1];
    };

    const handleKey = (e: KeyboardEvent) => {
      if (document.querySelector("[aria-modal='true']")) return;
      const key = keyName(e);
      const target = e.target as HTMLElement;

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && key === "z" && !isTyping(target)) {
        if (store.undoLatest()) e.preventDefault();
        return;
      }
      if (hasModifier(e) || e.isComposing) return;

      const card = cardOf(currentRef.current);
      const isInCard = Boolean(card && card !== target && card.contains(target));
      if (isTyping(target)) {
        if (target.matches("[type='search']")) {
          if (e.key === "Enter") move(0);
          else if (e.key === "Escape") target.blur();
        } else if (isInCard && (e.key === "Enter" || e.key === "Escape")) {
          // The field has dealt with the key by now. When it let go of the focus, that goes back to the card.
          setTimeout(() => document.activeElement === document.body && go(cardOf(currentRef.current)));
        }
        return;
      }
      if (isInCard && target.closest("[role='group']")) {
        if (e.key === "Escape") setTimeout(() => go(cardOf(currentRef.current)));
        return;
      }
      if (store.getState().isSelecting) {
        if (e.key === "Escape") store.stopSelecting();
        return;
      }

      const act = (action: () => void) => {
        e.preventDefault();
        action();
      };
      if (key === "n" || key === "a") {
        return act(() => {
          if (!press("[data-shortcut='add']")) return;
          // The new card becomes the current one, so Enter at its end comes back to it.
          setTimeout(() => {
            const added = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-card]");
            if (added) highlight(added.dataset.card!);
            if (added) setMode("typing");
          });
        });
      }
      if (key === "s" || key === "/") {
        return act(() => section()?.querySelector<HTMLInputElement>("input[type='search']:not(:disabled)")?.focus());
      }
      if (key === "j" || key === "ArrowRight") return act(() => move(1));
      if (key === "k" || key === "ArrowLeft") return act(() => move(-1));
      if (!card) return;
      if (key === "ArrowDown") return act(() => move(columns()));
      if (key === "ArrowUp") return act(() => move(-columns()));
      if (key === "Escape") {
        return act(() => {
          if (isDeleting()) {
            store.cancelDelete();
            go(card);
          } else {
            highlight(null);
            (document.activeElement as HTMLElement | null)?.blur();
          }
        });
      }
      if (key === "t") {
        return act(() => {
          if (!press("[aria-expanded='false']", card)) return;
          setTimeout(() => card.querySelector<HTMLElement>("[role='group'] :is(input, button)")?.focus());
        });
      }
      if (key === "d" || key === "Delete" || key === "Backspace") {
        return act(() => {
          if (isDeleting()) return;
          const next = neighbour();
          press("[data-shortcut='delete']", card);
          if (isDeleting()) setMode("deleting");
          else go(next); // a new card that was never saved goes without asking
        });
      }
      // On a button, Enter presses that button.
      if (key === "Enter" && !target.closest("button, a")) {
        return act(() => {
          if (!isDeleting()) return card.querySelector<HTMLInputElement>("input")?.focus();
          const next = neighbour();
          const deleted = currentRef.current!;
          if (store.getState().confirmingPair === deleted) void store.deletePair(deleted);
          else void store.deleteTag(deleted);
          go(next);
          if (!next) highlight(null);
        });
      }
    };

    // Anything done with the mouse, or a focus that goes elsewhere, ends it.
    const handlePointer = (e: Event) => {
      if (currentRef.current !== null && !(e.target as Element).closest?.("[data-corner]")) highlight(null);
    };
    const handleFocus = (e: FocusEvent) => {
      if (currentRef.current === null) return;
      const target = e.target as Element;
      if (target.closest("[data-corner]")) return;
      const card = cardOf(currentRef.current);
      if (!card?.contains(target)) return highlight(null);
      setMode(isTyping(target) ? "typing" : target.closest("[role='group']") ? "tags" : isDeleting() ? "deleting" : "card");
    };

    document.addEventListener("keydown", handleKey);
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("focusin", handleFocus);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("focusin", handleFocus);
    };
  }, [store, sectionRef, highlight]);

  return { current, mode, leave: useCallback(() => highlight(null), [highlight]) };
}
