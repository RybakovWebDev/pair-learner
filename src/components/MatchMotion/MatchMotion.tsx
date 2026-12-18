"use client";
import { ReactNode, useLayoutEffect, useRef } from "react";

import styles from "./MatchMotion.module.css";

// What a word does when its pair is answered, as in the app (iOS 1.1.0; `MatchMotion` and `PairMotion` there, written down
// in its docs/web-parity.md). Right, normal speed: two hops with a tilt, leaning either way by chance, squashed against the
// bottom edge between them and on landing, and a star at each side. Right, fast: a small pulse, a light sweeping across
// and two stars in the corners. Wrong: a short shake. The two words of a pair move alike.
//
// Moved frame by frame from the time since the answer, not with the browser's animations: Safari starts those late and
// skips what it missed. Only `transform` and `opacity` change, so nothing else on the page is laid out again.

export type MatchResult = "correct" | "incorrect" | null;

const HOP = 360;
const PULSE = 220;
const SHAKE = { normal: 200, fast: 150 };

/** When each answer started moving, by the clock of the frames: its two words move from the same moment, frame by frame. */
const starts = new Map<string, number>();

/** To three decimals: no tiny leftovers such as 3.7e-16 in a style. */
const r = (n: number) => Math.round(n * 1000) / 1000;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const bell = (ms: number, peak: number, radius: number) => (1 + Math.cos(Math.PI * Math.min(1, Math.abs(ms - peak) / radius))) / 2;

/** The hop at `ms`: how high (px), how far it leans (-1 to 1) and how much it's squashed. */
export function hop(ms: number) {
  const squash = 0.045 * bell(ms, 100, 55) + 0.065 * bell(ms, 310, 50);
  if (ms < 100) {
    const rise = Math.sin(((ms / 100) * Math.PI) / 2);
    return { height: 4 * rise, tilt: -rise, squash };
  }
  if (ms < 200) {
    const rise = Math.sin((((ms - 100) / 100) * Math.PI) / 2);
    return { height: 4 + 4 * rise - 1.8 * Math.sin(Math.PI * rise), tilt: 2 * rise * rise - 1, squash };
  }
  if (ms < 300) {
    const fall = (ms - 200) / 100;
    return { height: 8 * (1 - fall * fall), tilt: 1 - fall, squash };
  }
  return { height: 0, tilt: 0, squash };
}

interface MatchMotionProps {
  result: MatchResult;
  /** The same for both words of an answer, and another for the next one. */
  answerId: string;
  /** This pair leans the other way. */
  mirrored: boolean;
  fast: boolean;
  sparkles: boolean;
  children: ReactNode;
}

function MatchMotion({ result, answerId, mirrored, fast, sparkles, children }: MatchMotionProps) {
  const tileRef = useRef<HTMLSpanElement>(null);
  const firstRef = useRef<HTMLSpanElement>(null);
  const secondRef = useRef<HTMLSpanElement>(null);
  const lightRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const tile = tileRef.current;
    const first = firstRef.current;
    const second = secondRef.current;
    const light = lightRef.current;
    if (!tile || !first || !second || !light || result === null) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const kind = result === "incorrect" ? "shake" : fast ? "pulse" : "hop";
    const duration = kind === "shake" ? SHAKE[fast ? "fast" : "normal"] : kind === "pulse" ? PULSE : HOP;
    const decorate = kind !== "shake" && sparkles;
    const { width, height } = tile.getBoundingClientRect();
    const lean = (mirrored ? -1 : 1) * Math.min(2.3, 340 / Math.max(1, width));
    const stars = [first, second];

    if (decorate && kind === "hop") {
      // A star at the top on one side and at the bottom on the other, chosen anew for each answer.
      const startsLeft = Math.random() < 0.5;
      const inset = 0.07 + Math.random() * 0.09;
      const size = 21 + Math.random() * 7;
      const x = width * (startsLeft ? inset : 1 - inset);
      place(first, x, 5, size);
      place(second, width - x, height - 7, size * 0.85);
    } else if (decorate) {
      // In the corners: 16px at the top left moved 3 in and 2 up, 12px at the bottom right moved 5 in and 1 up.
      place(first, 8 + 3, 8 - 2, 16);
      place(second, width - 6 - 5, height - 6 - 1, 12);
    }
    if (decorate) stars.forEach((star) => (star.style.display = "block"));
    if (decorate && kind === "pulse") light.style.display = "block";

    let frame = 0;
    const draw = (now: number) => {
      if (!starts.has(answerId)) starts.set(answerId, now);
      const ms = Math.min(Math.max(0, now - starts.get(answerId)!), duration);
      const p = ms / duration;
      if (kind === "shake") {
        tile.style.transform = `translateX(${r(-Math.sin(3 * Math.PI * p) * Math.min(3, 9 * (1 - p)))}px)`;
      } else if (kind === "pulse") {
        tile.style.transform = `scale(${r(1 + 0.015 * Math.sin(Math.PI * Math.min(1, 2 * p)))})`;
        if (decorate) {
          const q = clamp((p - 0.08) / 0.72);
          light.style.setProperty("--x", `${r(1.8 * q - 0.4)}`);
          light.style.opacity = String(r(Math.sin(Math.PI * q)));
          stars.forEach((star) => (star.style.transform = `scale(${r(Math.sin(Math.PI * p))}) rotate(${r(90 * p)}deg)`));
        }
      } else {
        const { height: up, tilt, squash } = hop(ms);
        // Squashed from the bottom edge, leaning about the middle, lifted.
        tile.style.transform =
          `translateY(${r(-up)}px) rotate(${r(tilt * lean)}deg) ` +
          `translateY(${r(height / 2)}px) scale(${r(1 + 0.2 * squash)}, ${r(1 - squash)}) translateY(${r(-height / 2)}px)`;
        if (decorate) {
          [clamp(p / 0.78), clamp((p - 0.24) / 0.76)].forEach((phase, i) => {
            stars[i].style.transform = `scale(${r(Math.sin(Math.PI * phase))}) rotate(${r(180 * phase)}deg)`;
          });
        }
      }
      if (ms < duration) frame = requestAnimationFrame(draw);
      else end();
    };

    const end = () => {
      cancelAnimationFrame(frame);
      tile.style.transform = "";
      for (const el of [first, second, light]) {
        el.style.display = "";
        el.style.transform = "";
        el.style.opacity = "";
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      end();
      setTimeout(() => starts.delete(answerId), 1000);
    };
  }, [result, answerId, mirrored, fast, sparkles]);

  return (
    <span ref={tileRef} className={styles.tile}>
      {children}
      <span ref={lightRef} className={styles.light} aria-hidden='true' />
      <Star ref={firstRef} />
      <Star ref={secondRef} />
    </span>
  );
}

/** Puts a star's middle at x, y (px from the tile's top left). */
function place(star: HTMLElement, x: number, y: number, size: number) {
  Object.assign(star.style, { left: `${x - size / 2}px`, top: `${y - size / 2}px`, width: `${size}px`, height: `${size}px` });
}

/** The four-pointed star of the app, drawn on a 160 by 160 grid. */
const Star = ({ ref }: { ref: React.Ref<HTMLSpanElement> }) => (
  <span ref={ref} className={styles.star} aria-hidden='true'>
    <svg viewBox='0 0 160 160'>
      <path d='M80 0C80 0 84.28 41.29 101.5 58.5C118.71 75.72 160 80 160 80C160 80 118.71 84.28 101.5 101.5C84.28 118.71 80 160 80 160C80 160 75.72 118.71 58.5 101.5C41.29 84.28 0 80 0 80C0 80 41.29 75.72 58.5 58.5C75.72 41.29 80 0 80 0Z' />
    </svg>
  </span>
);

export default MatchMotion;
