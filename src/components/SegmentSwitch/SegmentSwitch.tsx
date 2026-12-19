"use client";
import { CSSProperties, useEffect, useId, useLayoutEffect, useRef } from "react";

import styles from "./SegmentSwitch.module.css";

interface SegmentSwitchProps<Value extends string | number> {
  /** Says what is being chosen, for screen readers. */
  label: string;
  options: { value: Value; title: string }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
  /** "tabs" when it switches between parts of a page; otherwise it's a choice (radio buttons). */
  kind?: "choice" | "tabs";
  /** "pill": the fill is a shape of its own. "cells": lines between the options and a fill from edge to edge, for a row of
   * numbers. "band": the same from side to side, for the top of a panel. */
  look?: "pill" | "cells" | "band";
  /** It stands on a card, so it has the page's colour. */
  onCard?: boolean;
}

/** The size of the words, and the least it may get to fit (owner's choice, 2026-12-19). */
const LARGEST = 15;
const SMALLEST = 13;

/** Lays a switch out where it stands, at once: words 15px, or smaller (all of the switch alike, down to 13px) where the
 * row wouldn't fit otherwise; the fill under the chosen segment; a row that scrolls with the chosen one in the middle (as
 * far as the row goes) and marked for the fades. The script after each switch runs it before the page is first drawn (on
 * a reload the words changed size a moment later, when the site's scripts had come), so it is turned into text: it uses
 * nothing from outside itself. */
function layOut(track: HTMLElement, largest: number, smallest: number) {
  // The chosen one as the CSS has it: before React runs, Settings' theme is chosen by the CSS, not the page.
  const chosen = parseInt(getComputedStyle(track).getPropertyValue("--index"), 10) || 0;
  const lane = track.firstElementChild as HTMLElement | null;
  const row = lane && (lane.firstElementChild as HTMLElement | null);
  if (!lane || !row) return;
  const options = row.querySelectorAll<HTMLElement>("[data-option]");
  const words: Range[] = [];
  for (let i = 0; i < options.length; i++) {
    const range = document.createRange();
    const nodes = options[i].childNodes;
    for (let j = 0; j < nodes.length; j++) {
      if (nodes[j].nodeType === 3 && (nodes[j].textContent || "").trim()) range.selectNodeContents(nodes[j]);
    }
    words.push(range);
  }
  const width = track.clientWidth;
  if (!width || !words.length) return;
  const room = parseFloat(getComputedStyle(track).getPropertyValue("--room")) || 12;
  const share = width / words.length;
  // The row's width: each segment an equal share, or its word with its room where that's wider (the CSS). Small sizes of
  // the system font are relatively wider, so it's measured, not worked out. (jsdom can't measure: there it stays 15px.)
  const rowWidth = () => {
    let sum = 0;
    for (let i = 0; i < words.length; i++) {
      const range = words[i] as Partial<Range>;
      const word = range.getBoundingClientRect ? range.getBoundingClientRect().width : 0;
      sum += Math.max(share, word + 2 * room);
    }
    return sum;
  };
  let size = largest;
  track.style.setProperty("--label-size", size + "px");
  // Smaller while the row would be wider than the switch, by the sum or by what the browser really lays out (a pixel or two
  // more: in Safari a row that fit by the sum still scrolled by 2px, and a word that could all be seen was faded, 2026-12-19).
  const tooWide = () => rowWidth() > width + 0.5 || lane.scrollWidth > lane.clientWidth;
  while (size > smallest && tooWide()) {
    size = Math.max(smallest, size - 0.25);
    track.style.setProperty("--label-size", size + "px");
  }
  // Put in place, not slid there.
  track.setAttribute("data-placing", "");
  const option = options[chosen];
  if (option) {
    track.style.setProperty("--fill-x", option.offsetLeft + "px");
    track.style.setProperty("--fill-width", option.offsetWidth + "px");
  }
  const hidden = lane.scrollWidth - lane.clientWidth;
  const scrolls = hidden > 0;
  track.toggleAttribute("data-scrolls", scrolls);
  if (scrolls && option) lane.scrollLeft = Math.max(0, Math.min(option.offsetLeft - (lane.clientWidth - option.offsetWidth) / 2, hidden));
  track.toggleAttribute("data-more-left", scrolls && lane.scrollLeft > 1);
  track.toggleAttribute("data-more-right", scrolls && lane.scrollLeft < hidden - 1);
  void track.offsetWidth; // drawn in place before the fill may slide again
  requestAnimationFrame(() => track.removeAttribute("data-placing"));
}

/** Options side by side, with the chosen one filled. The fill slides to a new choice. Every word has room beside it: where
 * equal segments can't give it that, a long word gets a wider one, the words get smaller, and in the end the row scrolls
 * (SegmentSwitch.module.css). */
function SegmentSwitch<Value extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  kind = "choice",
  look = "pill",
  onCard = false,
}: SegmentSwitchProps<Value>) {
  const name = useId();
  const index = options.findIndex((o) => o.value === value);
  const position = { "--count": options.length, "--index": index };
  const isTabs = kind === "tabs";
  const trackRef = useRef<HTMLDivElement>(null);
  const laneRef = useRef<HTMLDivElement>(null);
  const shownIndex = useRef<number | null>(null);

  // Laid out before it's drawn (a switch that comes later, as in the sign-in panel, has no script that ran), and again when
  // its width changes or the font comes. Scrolling only changes the fades. Set on the elements directly, so neither draws
  // anything anew.
  const titles = options.map((option) => option.title).join("\n");
  useLayoutEffect(() => {
    const track = trackRef.current;
    const lane = laneRef.current;
    const row = lane?.firstElementChild;
    if (!track || !lane || !row) return;
    let width = -1;
    const again = () => {
      if (track.clientWidth === width) return;
      width = track.clientWidth;
      layOut(track, LARGEST, SMALLEST);
    };
    const edges = () => {
      const hidden = lane.scrollWidth - lane.clientWidth;
      track.toggleAttribute("data-more-left", hidden > 0 && lane.scrollLeft > 1);
      track.toggleAttribute("data-more-right", hidden > 0 && lane.scrollLeft < hidden - 1);
    };
    again();
    const observer = new ResizeObserver(again);
    observer.observe(lane);
    lane.addEventListener("scroll", edges, { passive: true });
    let isCurrent = true;
    document.fonts?.ready.then(() => {
      if (!isCurrent) return;
      width = -1; // the font may have changed the words' widths
      again();
    });
    return () => {
      isCurrent = false;
      observer.disconnect();
      lane.removeEventListener("scroll", edges);
    };
  }, [titles]);

  // Another choice: the fill slides to it, and it glides to the middle where the row scrolls, as far as the row goes, so a
  // word tapped near an edge shows what's beyond it.
  useEffect(() => {
    const isFirst = shownIndex.current === null;
    shownIndex.current = index;
    if (isFirst) return; // laid out already
    const track = trackRef.current;
    const lane = laneRef.current;
    const option = lane?.querySelectorAll<HTMLElement>("[data-option]")[index];
    if (!track || !lane || !option) return;
    track.style.setProperty("--fill-x", `${option.offsetLeft}px`);
    track.style.setProperty("--fill-width", `${option.offsetWidth}px`);
    const hidden = lane.scrollWidth - lane.clientWidth;
    if (hidden <= 0) return;
    const left = Math.max(0, Math.min(option.offsetLeft - (lane.clientWidth - option.offsetWidth) / 2, hidden));
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lane.scrollTo({ left, behavior: still ? "instant" : "smooth" });
  }, [index]);

  return (
    <>
      <div
        ref={trackRef}
        className={styles.track}
        role={isTabs ? "tablist" : "radiogroup"}
        aria-label={label}
        data-look={look}
        data-on-card={onCard || undefined}
        style={position as CSSProperties}
        // The script below has laid it out already: sizes, the fill and the fades are on it.
        suppressHydrationWarning
      >
        <div ref={laneRef} className={styles.lane}>
          <div className={styles.row}>
            <span className={styles.fill} aria-hidden='true' />
            {options.map((option) =>
              isTabs ? (
                <button
                  key={option.value}
                  type='button'
                  role='tab'
                  className={styles.option}
                  data-option
                  aria-selected={option.value === value}
                  disabled={disabled}
                  onClick={() => onChange(option.value)}
                >
                  {option.title}
                </button>
              ) : (
                <label key={option.value} className={styles.option} data-option data-selected={option.value === value || undefined}>
                  <input
                    type='radio'
                    name={name}
                    checked={option.value === value}
                    disabled={disabled}
                    onChange={() => onChange(option.value)}
                  />
                  {option.title}
                </label>
              ),
            )}
          </div>
        </div>
      </div>
      {/* Lays the switch above out before the page is first drawn. Only the page as it comes runs it; React doesn't. */}
      <script
        // Its text is the function as each build of the site writes it, which may differ between the page and the browser's copy.
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: `try{(${layOut.toString()})(document.currentScript.previousElementSibling,${LARGEST},${SMALLEST})}catch(e){}`,
        }}
      />
    </>
  );
}

export default SegmentSwitch;
