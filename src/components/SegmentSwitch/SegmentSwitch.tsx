"use client";
import { CSSProperties, useId } from "react";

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
  const position = { "--count": options.length, "--index": options.findIndex((o) => o.value === value) };
  const isTabs = kind === "tabs";

  return (
    <div
      className={styles.track}
      role={isTabs ? "tablist" : "radiogroup"}
      aria-label={label}
      data-look={look}
      data-on-card={onCard || undefined}
      style={position as CSSProperties}
    >
      <span className={styles.fill} aria-hidden='true' />
      {options.map((option) =>
        isTabs ? (
          <button
            key={option.value}
            type='button'
            role='tab'
            className={styles.option}
            aria-selected={option.value === value}
            disabled={disabled}
            onClick={() => onChange(option.value)}
          >
            {option.title}
          </button>
        ) : (
          <label key={option.value} className={styles.option} data-selected={option.value === value || undefined}>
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
  );
}

export default SegmentSwitch;
