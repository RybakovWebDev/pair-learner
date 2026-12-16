import { RefObject, useLayoutEffect, useRef } from "react";

const TIMING = { duration: 240, easing: "cubic-bezier(0.3, 0, 0.2, 1)" };
const ID = "list-glide";

/** Lets the cards of a list (`data-card`) glide to their new places when others come or go. `cards` is what's in the list;
 * a new array means it may have changed. Only cards near the window move, as one transform each, so the graphics chip does
 * the work: framer's `layout` moves every card by script, which stalled a slow phone with 60 of them. */
export function useListGlide(listRef: RefObject<HTMLElement | null>, cards: unknown) {
  // Where each card was in the list, and how wide that was. `offsetTop` doesn't see transforms, so a card that's still on
  // its way counts as being where it's going.
  const before = useRef({ width: 0, places: new Map<string, { top: number; left: number }>() });

  useLayoutEffect(() => {
    const list = listRef.current;
    const old = before.current;
    const now = { width: list?.offsetWidth ?? 0, places: new Map<string, { top: number; left: number }>() };
    before.current = now;
    if (!list) return;
    const items = [...list.querySelectorAll<HTMLElement>(":scope > [data-card]")]
      .filter((item) => !item.dataset.motionPopId) // on its way out
      .map((item) => ({ item, key: item.dataset.card!, top: item.offsetTop, left: item.offsetLeft }));
    for (const { key, top, left } of items) now.places.set(key, { top, left });

    const isStill = !list.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (isStill || old.width !== now.width) return; // another layout: there's nothing to compare
    const height = window.innerHeight;
    const listTop = list.getBoundingClientRect().top - list.offsetTop;
    const isNear = (top: number) => listTop + top > -height / 2 && listTop + top < height;

    const moves = items.flatMap(({ item, key, top, left }) => {
      const from = old.places.get(key);
      if (!from || (from.top === top && from.left === left)) return [];
      const running = item.getAnimations().find((animation) => animation.id === ID);
      const { m41, m42 } = running ? new DOMMatrix(getComputedStyle(item).transform) : { m41: 0, m42: 0 };
      const x = from.left - left + m41;
      const y = from.top - top + m42;
      if (Math.abs(y) > height || !(isNear(top) || isNear(top + y))) return [];
      return [{ item, running, x, y }];
    });
    for (const { item, running, x, y } of moves) {
      running?.cancel();
      item.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: "none" }], { ...TIMING, id: ID });
    }
  }, [listRef, cards]);
}
