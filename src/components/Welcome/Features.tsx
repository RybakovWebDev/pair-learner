"use client";
import { CSSProperties, ReactNode, useCallback, useEffect, useRef, useState } from "react";

import styles from "./Features.module.css";

import { useI18n } from "@/i18n/I18n";
import { MAX_PAIRS } from "@/utils/fileUtils";

/** The longest of the animations in Features.module.css (ms). */
const PLAY_TIME = 1250;

/** What else the site can do, each with a small picture that plays when it comes into view, under
 * the mouse, and when it's tapped. */
function Features() {
  const { t } = useI18n();
  return (
    <ul className={styles.features}>
      <Feature art={<Collection />} title={t("Build your collection")}>
        {t("Add pairs as you go, or import up to {count} at once from a CSV or Excel file.", { count: MAX_PAIRS })}
      </Feature>
      <Feature art={<Tags />} title={t("Pick what to review")}>
        {t("Use tags to practice just the pairs you choose, by language or topic.")}
      </Feature>
      <Feature art={<Stopwatch />} title={t("Set your pace")}>
        {t("Try a 30-second round or leave the timer off. In endless mode, fresh pairs appear as you match.")}
      </Feature>
    </ul>
  );
}

function Feature({ art, title, children }: { art: ReactNode; title: string; children: ReactNode }) {
  const ref = useRef<HTMLLIElement>(null);
  const [plays, setPlays] = useState(0);
  const endsAt = useRef(0);

  // Whatever asks for it, a picture that's moving finishes first.
  const play = useCallback(() => {
    if (Date.now() < endsAt.current) return;
    endsAt.current = Date.now() + PLAY_TIME;
    setPlays((count) => count + 1);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && play(), { threshold: 0.6 });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, [play]);

  return (
    <li
      ref={ref}
      className={styles.feature}
      data-plays={plays}
      data-again={plays > 1 || undefined}
      onPointerEnter={(e) => e.pointerType === "mouse" && play()}
      onClick={play}
    >
      {/* A new element each time, which starts its animations again. */}
      <div key={plays} className={styles.art} aria-hidden='true'>
        {art}
      </div>
      <div>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
    </li>
  );
}

/** Rows that come in one after the other. */
const row = (index: number) => ({ "--row": index }) as CSSProperties;

const Collection = () => (
  <svg viewBox='0 0 64 68' fill='none' stroke='var(--color-control)' strokeWidth='1.5'>
    {[0, 1, 2].map((r) => (
      <g key={r} className={styles.row} style={row(r)}>
        {[0, 1].map((c) => (
          <g key={c} transform={`translate(${1 + c * 33} ${3.5 + r * 22})`}>
            <rect x='0.75' y='0.75' width='27.5' height='15.5' rx='4.5' fill='var(--color-background)' />
            <path d={(r + c) % 2 ? "M10 8.5h9" : "M7.5 8.5h14"} strokeWidth='2' strokeLinecap='round' />
          </g>
        ))}
      </g>
    ))}
  </svg>
);

function Tags() {
  const { t } = useI18n();
  return (
  <svg viewBox='0 0 64 68' fill='none' stroke='var(--color-control)' strokeWidth='1.5' strokeLinejoin='round'>
    {[t("Food"), t("German"), t("Animals")].map((name, r) => (
      <g key={name} className={styles.row} style={row(r)}>
        <g transform={`translate(1 ${1.5 + r * 23})`}>
          <path d='M0.75 9.5 9 0.75H57.5a4 4 0 0 1 4 4V14.25a4 4 0 0 1-4 4H9Z' fill='var(--color-background)' />
          <circle cx='9' cy='9.5' r='2' fill='var(--color-control)' stroke='none' />
          {/* A long name in another language is pressed to fit the tag. */}
          <text
            x='14'
            y='13.4'
            fill='var(--color-text)'
            stroke='none'
            {...(name.length > 8 && { textLength: 44, lengthAdjust: "spacingAndGlyphs" })}
          >
            {name}
          </text>
        </g>
      </g>
    ))}
  </svg>
  );
}

const Stopwatch = () => (
  <svg viewBox='0 0 64 68' fill='none' stroke='var(--color-control)' strokeLinecap='round'>
    <path d='M28 7h8' strokeWidth='4' />
    <circle cx='32' cy='36' r='21.75' strokeWidth='2.5' fill='var(--color-background)' />
    <path className={styles.hand} d='M32 36V21' strokeWidth='3' />
    <circle cx='32' cy='36' r='2.5' fill='var(--color-control)' stroke='none' />
  </svg>
);

export default Features;
