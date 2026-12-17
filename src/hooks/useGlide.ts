import { useCallback, useEffect, useRef } from "react";

/** A spring without a bounce, about as fast as the one the app moves these with: how much of the way is done after `ms`. */
const spring = (ms: number) => 1 - (1 + 0.024 * ms) * Math.exp(-0.024 * ms);
/** The most one frame may move things on (two frames of a 60 Hz screen). */
const LONGEST_STEP = 34;
const FADE = 220;

/** Copies of what's about to go, to fade out in its place. (What has `data-leaves` has done so already.) */
function copiesOf(section: HTMLElement) {
  return [...section.querySelectorAll<HTMLElement>("[data-fades]:not([data-leaves])")].map((original) => {
    const { left, top, width, height } = original.getBoundingClientRect();
    const copy = original.cloneNode(true) as HTMLElement;
    Object.assign(copy.style, { position: "fixed", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, margin: "0", animation: "none" });
    for (const el of copy.querySelectorAll("[id], [name], [role]")) ["id", "name", "role"].forEach((name) => el.removeAttribute(name));
    return { original, copy };
  });
}

const uprightSize = (el: Element) => parseFloat(getComputedStyle(el).fontSize);

/** Lets the parts of a page glide from where they were to where a change of layout puts them. Call `measure` before the
 * change and `glide` in a layout effect after it. Everything is in its new place at once, only drawn on its way there
 * (transforms), so nothing waits for it and a word can be picked meanwhile.
 *
 * What glides: the board's rows and whatever has `data-glides`. Their text (`data-text`) keeps its shape while the button
 * around it changes size. What has `data-fades` and is gone after the change fades out where it was. */
export function useGlide() {
  const ref = useRef<HTMLElement>(null);
  const before = useRef(new Map<Element, { rect: DOMRect; fontSize: number | null; background: string }>());
  const leaving = useRef<{ className: string; copies: ReturnType<typeof copiesOf> }>(undefined);

  const parts = () => [...(ref.current?.querySelectorAll<HTMLElement>("li, [data-glides]") ?? [])];
  const textOf = (part: Element) => part.querySelector("[data-text]");

  /** Puts everything in its place at once, if it's still on its way. */
  const finish = useRef<() => void>(undefined);
  useEffect(() => () => finish.current?.(), []);

  const measure = useCallback(() => {
    before.current = new Map(
      parts().map((part) => {
        const text = textOf(part);
        return [part, { rect: part.getBoundingClientRect(), fontSize: text && uprightSize(text), background: getComputedStyle(part).backgroundColor }];
      }),
    );
    if (ref.current) leaving.current = { className: ref.current.className, copies: copiesOf(ref.current) };
  }, []);

  const glide = useCallback(() => {
    const from = before.current;
    before.current = new Map();
    const { className, copies } = leaving.current ?? { className: "", copies: [] };
    leaving.current = undefined;
    finish.current?.();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const gone = copies.filter(({ original }) => !original.isConnected);
    if (gone.length > 0 && typeof ref.current?.animate === "function") {
      const place = document.createElement("div");
      place.className = className; // some of the styles go by it
      place.style.display = "contents";
      place.inert = true;
      place.ariaHidden = "true";
      place.append(...gone.map(({ copy }) => copy));
      ref.current.before(place); // so that everything else is drawn over it
      for (const { copy } of gone)
        copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE, easing: "ease-out", fill: "forwards" }).onfinish = () => place.remove();
    }
    // All measured before the first one is moved: the browser then works out the layout only once.
    const moves = parts().flatMap((part) => {
      const old = from.get(part);
      const now = part.getBoundingClientRect();
      if (!old || !old.rect.width || !now.width) return [];
      const text = textOf(part) as HTMLElement | null;
      const scale = { x: old.rect.width / now.width, y: old.rect.height / now.height };
      const grow = text && old.fontSize ? old.fontSize / uprightSize(text) : 1;
      const isSameSize = [scale.x, scale.y, grow].every((ratio) => Math.abs(ratio - 1) < 0.001);
      return { part, text, x: old.rect.left - now.left, y: old.rect.top - now.top, scale, grow, isSameSize };
    });

    const draw = (done: number) => {
      const left = 1 - done;
      for (const { part, text, x, y, scale, grow, isSameSize } of moves) {
        const move = `translate(${x * left}px, ${y * left}px)`;
        if (isSameSize) {
          part.style.transform = move;
          continue;
        }
        const now = { x: 1 + (scale.x - 1) * left, y: 1 + (scale.y - 1) * left };
        part.style.transform = `${move} scale(${now.x}, ${now.y})`;
        const size = 1 + (grow - 1) * left;
        if (text) text.style.transform = `scale(${size / now.x}, ${size / now.y})`;
      }
    };

    for (const { part } of moves) {
      part.style.transformOrigin = "0 0";
      part.style.willChange = "transform";
      if (!part.hasAttribute("data-glides")) continue;
      // Start turns into Stop as it leaves: the second click of a double click mustn't catch it on its way.
      part.style.pointerEvents = "none";
      // It's also still coming up from the press, which would show as a bump once it has arrived.
      part.style.transitionProperty = "background-color, box-shadow";
      // The pressed colour goes while it's on its way. (Its own transition ends when React moves it in the page.)
      const background = from.get(part)?.background;
      if (background && background !== getComputedStyle(part).backgroundColor)
        part.animate?.([{ backgroundColor: background }, {}], { duration: FADE, easing: "ease-out" });
    }
    ref.current?.setAttribute("data-gliding", "");
    draw(0);

    // Frame by frame, not with the browser's own animations: Safari starts those late while it's still drawing the new page,
    // and then skips what it missed. Here a frame that took long moves things on by a normal step, so nothing jumps.
    let frame = 0;
    let time = 0;
    let waited = 0;
    let last: number | null = null;
    const end = () => {
      cancelAnimationFrame(frame);
      finish.current = undefined;
      ref.current?.removeAttribute("data-gliding");
      for (const { part, text } of moves) {
        for (const name of ["transform", "transform-origin", "will-change", "pointer-events", "transition-property"])
          part.style.removeProperty(name);
        text?.style.removeProperty("transform");
      }
    };
    const step = (now: number) => {
      const gap = last === null ? Infinity : now - last;
      last = now;
      // It sets off once the new page has been drawn, which shows in a frame that came in time. It doesn't wait for long:
      // a phone that saves power has only slow ones.
      if (time === 0 && gap > 25 && waited++ < 3) return void (frame = requestAnimationFrame(step));
      time += Math.min(gap, time === 0 ? LONGEST_STEP / 2 : LONGEST_STEP);
      const done = spring(time);
      if (done > 0.999) return end();
      draw(done);
      frame = requestAnimationFrame(step);
    };
    finish.current = end;
    frame = requestAnimationFrame(step);
  }, []);

  return { ref, measure, glide };
}
