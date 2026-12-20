"use client";
import { ReactNode, useEffect, useId, useRef, useState } from "react";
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
  /** Under the list, and always in view: the list scrolls behind it. Not shown with an empty list. */
  footer?: ReactNode;
  /** Shown in place of an empty list. */
  empty?: ReactNode;
  disabled?: boolean;
}

/** A row that opens a small list to tick several things in, anchored to the row's right end. A tick counts at once and the
 * list stays open; Escape or a click elsewhere closes it. */
function TickMenu({ trigger, content, label, items, isOpen, onOpenChange, onToggle, all, footer, empty, disabled }: TickMenuProps) {
  const id = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // A closed list stays for the moment it takes to fade out, out of reach.
  const [wasOpen, setWasOpen] = useState(isOpen);
  const [isLeaving, setIsLeaving] = useState(false);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    setIsLeaving(!isOpen);
  }
  useEffect(() => {
    if (!isLeaving) return;
    const timer = setTimeout(() => setIsLeaving(false), 100);
    return () => clearTimeout(timer);
  }, [isLeaving]);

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
      <Check size={18} strokeWidth={2.5} aria-hidden='true' />
    </label>
  );
  const handleArrows = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const boxes = [...(listRef.current?.querySelectorAll<HTMLInputElement>("input:not(:disabled)") ?? [])];
    const index = boxes.indexOf(e.target as HTMLInputElement) + (e.key === "ArrowDown" ? 1 : -1);
    boxes[Math.min(Math.max(index, 0), boxes.length - 1)]?.focus();
  };
  const isAllOn = items.every((item) => item.isOn);
  const hasFooter = !!footer && items.length > 0;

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
          <svg viewBox='0 0 16 20' fill='none' stroke='currentColor' aria-hidden='true'>
            <path d='M4 7l4-4 4 4M4 13l4 4 4-4' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' />
          </svg>
        </button>
      </div>
      {(isOpen || isLeaving) && (
        <div
          ref={listRef}
          id={id}
          role='group'
          aria-label={label}
          className={styles.list}
          aria-hidden={isLeaving || undefined}
          inert={isLeaving}
          onKeyDown={handleArrows}
        >
          <div className={styles.items} data-above-footer={hasFooter || undefined}>
            {items.length === 0 && empty}
            {all && items.length > 0 && row("all", all.name, isAllOn, () => all.onToggle(!isAllOn))}
            {items.map((item) => row(item.id, item.name, item.isOn, () => onToggle(item.id)))}
          </div>
          {hasFooter && <div className={styles.footer}>{footer}</div>}
        </div>
      )}
    </div>
  );
}

export default TickMenu;
