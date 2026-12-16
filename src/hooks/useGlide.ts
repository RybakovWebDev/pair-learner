import { useCallback, useRef } from "react";

const DURATION = 260;
const EASING = "cubic-bezier(0.3, 0.1, 0.1, 1)";

const uprightSize = (el: Element) => parseFloat(getComputedStyle(el).fontSize);

/** Lets the parts of a page glide from where they were to where a change of layout puts them. Call `measure` before the
 * change and `glide` in a layout effect after it. Everything is in its new place at once, only drawn on its way there
 * (transforms), so nothing waits for it and a word can be picked meanwhile.
 *
 * What glides: the board's rows and whatever has `data-glides`. Their text (`data-text`) keeps its shape while the button
 * around it changes size. */
export function useGlide() {
  const ref = useRef<HTMLElement>(null);
  const before = useRef(new Map<Element, { rect: DOMRect; fontSize: number | null }>());

  const parts = () => [...(ref.current?.querySelectorAll<HTMLElement>("li, [data-glides]") ?? [])];
  const textOf = (part: Element) => part.querySelector("[data-text]");

  const measure = useCallback(() => {
    before.current = new Map(
      parts().map((part) => {
        const text = textOf(part);
        return [part, { rect: part.getBoundingClientRect(), fontSize: text && uprightSize(text) }];
      }),
    );
  }, []);

  const glide = useCallback(() => {
    const from = before.current;
    before.current = new Map();
    if (!ref.current?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // All measured before the first one is moved: the browser then works out the layout only once.
    const moves = parts().flatMap((part) => {
      const old = from.get(part);
      const now = part.getBoundingClientRect();
      if (!old || !old.rect.width || !now.width) return [];
      const text = textOf(part);
      return [{ part, old, now, text, grow: text && old.fontSize ? old.fontSize / uprightSize(text) : 1 }];
    });
    for (const { part, old, now, text, grow } of moves) {
      const x = old.rect.width / now.width;
      const y = old.rect.height / now.height;
      const timing = { duration: DURATION, easing: EASING };
      const motion = part.animate(
        [
          {
            transformOrigin: "0 0",
            transform: `translate(${old.rect.left - now.left}px, ${old.rect.top - now.top}px) scale(${x}, ${y})`,
          },
          { transformOrigin: "0 0", transform: "none" },
        ],
        timing,
      );
      // Start turns into Stop as it leaves: the second click of a double click mustn't catch it on its way.
      if (part.hasAttribute("data-glides")) {
        part.style.pointerEvents = "none";
        motion.onfinish = motion.oncancel = () => (part.style.pointerEvents = "");
      }
      text?.animate([{ transform: `scale(${grow / x}, ${grow / y})` }, { transform: "none" }], timing);
    }
  }, []);

  return { ref, measure, glide };
}
