"use client";
import { MouseEvent, ReactNode, useRef } from "react";

// Opening has a quick start and a long settle; closing is shorter: the answer has been read.
const OPEN = { duration: 300, easing: "cubic-bezier(0.25, 1, 0.5, 1)" };
const CLOSE = { duration: 220, easing: "cubic-bezier(0.4, 0, 0.2, 1)" };

interface UnfoldProps {
  className?: string;
  summary: ReactNode;
  children: ReactNode;
}

/** A `<details>` whose content unfolds and folds back, in every browser (Safari can't animate a details by itself). A
 * click on the way turns it around from where it is. What's inside stays on the page while it's closed, so a search in
 * the page finds it, and opens it. */
function Unfold({ className, summary, children }: UnfoldProps) {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  /** Where it's going, while it moves. */
  const heading = useRef<"open" | "closed" | null>(null);
  const motion = useRef<Animation | null>(null);

  const toggle = (e: MouseEvent) => {
    const details = detailsRef.current;
    const body = bodyRef.current;
    if (!details || !body || typeof body.animate !== "function") return; // the browser opens it at once
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.preventDefault();

    const closing = (heading.current ?? (details.open ? "open" : "closed")) === "open";
    const from = details.open ? body.getBoundingClientRect().height : 0;
    motion.current?.cancel();
    details.open = true; // also while it closes: it has to be seen to fold
    const full = body.scrollHeight || 1;
    const to = closing ? 0 : full;
    const { duration, easing } = closing ? CLOSE : OPEN;
    // After a turn only the rest of the way is left, which takes less time.
    const share = Math.max(Math.abs(to - from) / full, 0.35);
    heading.current = closing ? "closed" : "open";
    details.toggleAttribute("data-closing", closing); // what's drawn as open turns at once, such as an arrow
    const step = body.animate(
      [
        { height: `${from}px`, opacity: from / full },
        { height: `${to}px`, opacity: closing ? 0 : 1 },
      ],
      { duration: duration * share, easing },
    );
    motion.current = step;
    step.onfinish = () => {
      motion.current = null;
      heading.current = null;
      details.removeAttribute("data-closing");
      if (closing) details.open = false;
    };
  };

  return (
    <details ref={detailsRef} className={className}>
      <summary onClick={toggle}>{summary}</summary>
      <div ref={bodyRef} style={{ overflow: "clip" }}>
        {children}
      </div>
    </details>
  );
}

export default Unfold;
