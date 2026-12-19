"use client";
import { CSSProperties, useEffect, useId, useRef } from "react";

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

/** Options side by side, with the chosen one filled. The fill slides to a new choice. */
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

  // The chosen one, for placing the fill when the switch gets another width (kept by the effect below).
  const indexRef = useRef(index);

  /** The fill under the chosen segment, as wide as it (segments can differ). `still`: in place at once, not sliding. */
  const placeFill = (chosen: number, still: boolean) => {
    const track = trackRef.current;
    const option = laneRef.current?.querySelectorAll<HTMLElement>("[data-option]")[chosen];
    if (!track || !option) return;
    if (still) track.setAttribute("data-placing", "");
    track.style.setProperty("--fill-x", `${option.offsetLeft}px`);
    track.style.setProperty("--fill-width", `${option.offsetWidth}px`);
    if (still) {
      void track.offsetWidth; // drawn there before the slide is on again
      requestAnimationFrame(() => track.removeAttribute("data-placing"));
    }
  };

  // Words are 15px. Where they don't fit side by side with their room beside them, they get smaller, all of one switch
  // alike, down to 13px; where that's still too wide, the row scrolls (CSS). This sets the size, places the fill, and says
  // whether it scrolls and which sides have more, for the fades. Set on the elements directly, so neither scrolling nor a
  // new size draws anything anew.
  const titles = options.map((option) => option.title).join("\n");
  useEffect(() => {
    const track = trackRef.current;
    const lane = laneRef.current;
    const row = lane?.firstElementChild;
    if (!track || !lane || !row) return;
    const words = [...row.querySelectorAll<HTMLElement>("[data-option]")].map((option) => {
      const range = document.createRange();
      const text = [...option.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
      if (text) range.selectNodeContents(text);
      return range;
    });
    // (jsdom, in the unit tests, can't measure text: there the words stay 15px.)
    const wordWidth = (word: Range) => word.getBoundingClientRect?.().width ?? 0;
    let fittedFor = -1;
    const fit = () => {
      const width = track.clientWidth;
      if (width === fittedFor || words.length === 0) return;
      fittedFor = width;
      const room = parseFloat(getComputedStyle(track).getPropertyValue("--room")) || 12;
      const share = width / words.length;
      // The row's width: each segment an equal share, or its word with its room where that's wider (the CSS).
      const rowWidth = () => words.reduce((sum, word) => sum + Math.max(share, wordWidth(word) + 2 * room), 0);
      // Small sizes of the system font are relatively wider, so it's measured, not worked out.
      let size = LARGEST;
      track.style.setProperty("--label-size", `${size}px`);
      while (size > SMALLEST && rowWidth() > width + 0.5) {
        size = Math.max(SMALLEST, size - 0.25);
        track.style.setProperty("--label-size", `${size}px`);
      }
    };
    const edges = () => {
      const hidden = lane.scrollWidth - lane.clientWidth;
      const scrolls = hidden > 1;
      track.toggleAttribute("data-scrolls", scrolls);
      track.toggleAttribute("data-more-left", scrolls && lane.scrollLeft > 1);
      track.toggleAttribute("data-more-right", scrolls && lane.scrollLeft < hidden - 1);
    };
    const laidOut = () => {
      placeFill(indexRef.current, true);
      edges();
    };
    const refresh = () => {
      fit();
      laidOut();
    };
    refresh();
    // The switch's width: the size anew. The row's (a new size): the fill and whether it scrolls. Scrolling: the fades.
    const outer = new ResizeObserver(refresh);
    outer.observe(lane);
    const inner = new ResizeObserver(laidOut);
    inner.observe(row);
    lane.addEventListener("scroll", edges, { passive: true });
    let isCurrent = true;
    document.fonts?.ready.then(() => {
      if (!isCurrent) return;
      fittedFor = -1; // the font may have changed the words' widths
      refresh();
    });
    return () => {
      isCurrent = false;
      outer.disconnect();
      inner.disconnect();
      lane.removeEventListener("scroll", edges);
    };
  }, [titles]);

  // The fill slides to the chosen one, which comes to the middle where the row scrolls, as far as the row goes, so a word
  // tapped near an edge shows what's beyond it: at once when the page opens, gliding when another is chosen.
  useEffect(() => {
    const lane = laneRef.current;
    const option = lane?.querySelectorAll<HTMLElement>("[data-option]")[index];
    const isFirst = shownIndex.current === null;
    shownIndex.current = index;
    indexRef.current = index;
    placeFill(index, isFirst);
    if (!lane || !option || lane.scrollWidth - lane.clientWidth <= 1) return;
    const left = Math.max(0, Math.min(option.offsetLeft - (lane.clientWidth - option.offsetWidth) / 2, lane.scrollWidth - lane.clientWidth));
    const still = isFirst || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    lane.scrollTo({ left, behavior: still ? "instant" : "smooth" });
  }, [index]);

  return (
    <div
      ref={trackRef}
      className={styles.track}
      role={isTabs ? "tablist" : "radiogroup"}
      aria-label={label}
      data-look={look}
      data-on-card={onCard || undefined}
      style={position as CSSProperties}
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
  );
}

export default SegmentSwitch;
