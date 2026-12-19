"use client";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import Cookies from "js-cookie";
import { Check, Globe } from "react-feather";

import styles from "./LanguageMenu.module.css";

import { useI18n } from "@/i18n/I18n";
import { LANG_COOKIE, LANGUAGES, nameOf, pathIn, type Lang } from "@/i18n/languages";
import { usePathname } from "@/i18n/navigation";

/** Pages that are only in English: another language goes to its home page from there. */
const ENGLISH_ONLY = /^\/(?:error|auth)(?:\/|$)/;

// The list in Settings opens as the questions on the home page do (Unfold): a quick start and a long settle, and a
// shorter way back.
const OPEN = { duration: 300, easing: "cubic-bezier(0.25, 1, 0.5, 1)" };
const CLOSE = { duration: 220, easing: "cubic-bezier(0.4, 0, 0.2, 1)" };

/** The site's languages, each in its own name. In the header (`look="icon"`) a globe button opens them as a small menu;
 * in Settings (`look="row"`) the row with the globe and the language's name, as in the app, opens them below it, inside
 * its card. Each is a real link to the same page in that language, so search engines find them too. Choosing one
 * remembers it (`firstPaint.ts` goes there next time) and loads the page anew: another language has its own root layout.
 * Choosing the one in use, Escape or a click anywhere else closes the list. */
function LanguageMenu({ look }: { look: "icon" | "row" }) {
  const { lang, t } = useI18n();
  const path = usePathname();
  const id = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const isRow = look === "row";

  // The menu: a closed one stays for the moment it takes to fade out, out of reach (as TickMenu's).
  const [wasOpen, setWasOpen] = useState(isOpen);
  const [isLeaving, setIsLeaving] = useState(false);
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    setIsLeaving(!isOpen && !isRow);
  }
  useEffect(() => {
    if (!isLeaving) return;
    const timer = setTimeout(() => setIsLeaving(false), 100);
    return () => clearTimeout(timer);
  }, [isLeaving]);

  // The row's list: its height goes from where it is to where it's going, so a click on the way turns it around.
  const panelRef = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const motion = useRef<Animation | null>(null);
  const open = (next: boolean) => {
    if (isRow && panelRef.current) from.current = panelRef.current.getBoundingClientRect().height;
    setIsOpen(next);
  };
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const start = from.current;
    from.current = null;
    if (!panel || start === null || typeof panel.animate !== "function") return;
    motion.current?.cancel();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const full = panel.scrollHeight || 1;
    const to = isOpen ? full : 0;
    const { duration, easing } = isOpen ? OPEN : CLOSE;
    const share = Math.max(Math.abs(to - start) / full, 0.35); // the rest of the way takes less time
    motion.current = panel.animate(
      [
        { height: `${start}px`, opacity: start / full },
        { height: `${to}px`, opacity: isOpen ? 1 : 0 },
      ],
      { duration: duration * share, easing },
    );
    motion.current.onfinish = () => (motion.current = null);
  }, [isOpen]);

  // In the header the menu lines up with the globe's right side. On a phone the globe is far from the window's right edge,
  // and the menu went out of the window at the left (half of every name cut off at 320 px): it moves right just enough
  // to stay 1rem inside. Measured from the globe, not the menu, whose opening animation scales it.
  useLayoutEffect(() => {
    const list = listRef.current;
    const wrapper = wrapperRef.current;
    if (isRow || !isOpen || !list || !wrapper) return;
    const margin = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const left = wrapper.getBoundingClientRect().right - list.offsetWidth;
    list.style.setProperty("--shift", `${Math.max(0, margin - left)}px`);
  }, [isOpen, isRow]);

  useEffect(() => {
    if (!isOpen) return;
    if (!isRow) listRef.current?.scrollIntoView?.({ block: "nearest" });
    const closeOutside = (e: Event) => {
      if (!wrapperRef.current?.contains(e.target as Node)) open(false);
    };
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      open(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `open` only reads refs and sets state
  }, [isOpen, isRow]);

  const target = ENGLISH_ONLY.test(path) ? "/" : path;

  const choose = (e: React.MouseEvent, code: Lang, href: string) => {
    // A new tab or window is just a visit to that address; the choice is made here.
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    Cookies.set(LANG_COOKIE, code, { expires: 365, sameSite: "lax" });
    if (code === lang) {
      open(false);
      return;
    }
    window.location.assign(href + window.location.search + window.location.hash);
  };

  const handleArrows = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const links = [...(listRef.current?.querySelectorAll("a") ?? [])];
    const index = links.indexOf(e.target as HTMLAnchorElement) + (e.key === "ArrowDown" ? 1 : -1);
    links[Math.min(Math.max(index, 0), links.length - 1)]?.focus();
  };

  const list = (
    <ul
      ref={listRef}
      id={id}
      aria-label={t("Language")}
      className={isRow ? styles.inline : styles.list}
      aria-hidden={isLeaving || undefined}
      inert={isLeaving}
      onKeyDown={handleArrows}
    >
      {LANGUAGES.map(({ code, name }) => {
        const href = pathIn(code, target);
        return (
          <li key={code}>
            <a
              href={href}
              hrefLang={code}
              lang={code}
              className={styles.row}
              aria-current={code === lang ? "true" : undefined}
              onClick={(e) => choose(e, code, href)}
            >
              <Check size={18} strokeWidth={2.5} aria-hidden='true' />
              <span className={styles.name}>{name}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div ref={wrapperRef} className={styles.wrapper} data-look={look}>
      <button
        ref={triggerRef}
        type='button'
        className={styles.trigger}
        aria-label={isRow ? `${t("Language")}: ${nameOf(lang)}` : t("Language")}
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => open(!isOpen)}
      >
        <Globe size={isRow ? 20 : "1.5rem"} aria-hidden='true' />
        {isRow && (
          <>
            <span className={styles.current} lang={lang}>
              {nameOf(lang)}
            </span>
            <svg className={styles.chevrons} viewBox='0 0 16 20' fill='none' stroke='currentColor' aria-hidden='true'>
              <path d='M4 7l4-4 4 4M4 13l4 4 4-4' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round' />
            </svg>
          </>
        )}
      </button>
      {isRow ? (
        // Always there, so it can unfold; closed, it takes no room and can't be reached.
        <div ref={panelRef} className={styles.panel} data-open={isOpen || undefined} inert={!isOpen}>
          {list}
        </div>
      ) : (
        (isOpen || isLeaving) && list
      )}
    </div>
  );
}

export default LanguageMenu;
