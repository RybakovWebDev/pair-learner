import { useCallback, useRef } from "react";

// As close as a curve gets to the spring the app moves these with (0.3 s, bounce 0.15).
const DURATION = 300;
const EASING = "cubic-bezier(0.35, 0.4, 0.15, 1)";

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

  /** Ends the wait for the new page to be drawn, if there is one: see below. */
  const release = useRef<() => void>(undefined);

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
    release.current?.();
    if (!ref.current?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // All measured before the first one is moved: the browser then works out the layout only once.
    const moves = parts().flatMap((part) => {
      const old = from.get(part);
      const now = part.getBoundingClientRect();
      if (!old || !old.rect.width || !now.width) return [];
      const text = textOf(part) as HTMLElement | null;
      const x = old.rect.width / now.width;
      const y = old.rect.height / now.height;
      const grow = text && old.fontSize ? old.fontSize / uprightSize(text) : 1;
      return {
        part,
        start: `translate(${old.rect.left - now.left}px, ${old.rect.top - now.top}px) scale(${x}, ${y})`,
        text,
        textStart: `scale(${grow / x}, ${grow / y})`,
      };
    });

    // Everything is held in its old place until the new page has been drawn, and only then sets off. Safari's clock runs
    // while it draws, which takes a phone a few frames: the parts would first be seen well on their way.
    for (const { part, start, text, textStart } of moves) {
      part.style.transformOrigin = "0 0"; // (as a part of the animation, Safari wouldn't leave it to the graphics chip)
      if (part.hasAttribute("data-glides")) {
        // Start turns into Stop as it leaves: the second click of a double click mustn't catch it on its way.
        part.style.pointerEvents = "none";
        // It's also still coming up from the press, which would show as a bump once it has arrived.
        part.style.transitionProperty = "background-color, box-shadow";
      }
      part.style.transform = start;
      if (text) text.style.transform = textStart;
    }
    const letGo = () => {
      cancelAnimationFrame(frame);
      release.current = undefined;
      for (const { part, text } of moves) {
        part.style.transform = "";
        if (text) text.style.transform = "";
      }
    };
    const setOff = () => {
      letGo();
      const timing = { duration: DURATION, easing: EASING };
      for (const { part, start, text, textStart } of moves) {
        const motion = part.animate([{ transform: start }, { transform: "none" }], timing);
        text?.animate([{ transform: textStart }, { transform: "none" }], timing);
        if (!part.hasAttribute("data-glides")) continue;
        motion.onfinish = motion.oncancel = () => {
          part.style.pointerEvents = "";
          part.style.transitionProperty = "";
        };
      }
    };
    release.current = letGo;
    let frame = requestAnimationFrame(() => (frame = requestAnimationFrame(setOff)));
  }, []);

  return { ref, measure, glide };
}
