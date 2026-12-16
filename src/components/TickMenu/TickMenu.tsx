"use client";
import { ReactNode, useEffect, useId, useRef } from "react";
import { Check } from "react-feather";

import styles from "./TickMenu.module.css";

interface TickMenuProps {
  /** The row that opens the list, as one button... */
  trigger?: ReactNode;
  /** ...or a row that can be used itself (scrolled, say), with the button at its end. A click on the row opens the list too. */
  content?: ReactNode;
  /** What the list is, for screen readers. */
  label: string;
  items: { id: string; name: string; isOn: boolean }[];
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onToggle: (id: string) => void;
  /** A first row that ticks or unticks everything. */
  all?: { name: string; onToggle: (isOn: boolean) => void };
  /** Shown in place of an empty list. */
  empty?: ReactNode;
  disabled?: boolean;
}

/** A row that opens a small list to tick several things in, anchored to the row's right end. A tick counts at once and the
 * list stays open; Escape or a click elsewhere closes it. */
function TickMenu({ trigger, content, label, items, isOpen, onOpenChange, onToggle, all, empty, disabled }: TickMenuProps) {
  const id = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    listRef.current?.scrollIntoView?.({ block: "nearest" });
    const closeOutside = (e: Event) => {
      if (!wrapperRef.current?.contains(e.target as Node)) onOpenChange(false);
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      onOpenChange(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen, onOpenChange]);

  const row = (key: string, name: string, isOn: boolean, toggle: () => void) => (
    <label key={key} className={styles.row}>
      <input type='checkbox' checked={isOn} onChange={toggle} />
      <span className={styles.name}>{name}</span>
      <Check size={20} aria-hidden='true' />
    </label>
  );
  const isAllOn = items.every((item) => item.isOn);

  return (
    <div ref={wrapperRef} className={styles.wrapper}>
      <div
        className={content ? styles.contentRow : undefined}
        onClick={content && !disabled ? () => onOpenChange(!isOpen) : undefined}
      >
        {content}
        <button
          ref={triggerRef}
          type='button'
          className={styles.trigger}
          aria-label={content ? label : undefined}
          aria-expanded={isOpen}
          aria-controls={id}
          disabled={disabled}
          onClick={content ? undefined : () => onOpenChange(!isOpen)}
        >
          {trigger}
          <svg width='16' height='20' viewBox='0 0 16 20' fill='none' stroke='currentColor' aria-hidden='true'>
            <path d='M4 7l4-4 4 4M4 13l4 4 4-4' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' />
          </svg>
        </button>
      </div>
      {isOpen && (
        <div ref={listRef} id={id} role='group' aria-label={label} className={styles.list}>
          {items.length === 0 && empty}
          {all && items.length > 0 && row("all", all.name, isAllOn, () => all.onToggle(!isAllOn))}
          {items.map((item) => row(item.id, item.name, item.isOn, () => onToggle(item.id)))}
        </div>
      )}
    </div>
  );
}

export default TickMenu;
