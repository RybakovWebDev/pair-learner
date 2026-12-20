"use client";
import { MouseEvent, useLayoutEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { usePathname } from "@/i18n/navigation";

import styles from "./TabBar.module.css";

import { MENU_ITEMS } from "@/constants";
import { useI18n } from "@/i18n/I18n";

declare global {
  interface Window {
    /** Symbols only, if the names don't fit: see `firstPaint.ts`. */
    __fitTabs?: (bar: HTMLElement) => void;
  }
}

/** The signed-in pages, as in the app: a bar at the bottom of a phone or tablet, within reach of the thumbs, and at the
 * top of a wider screen. */
function TabBar({ "data-if": dataIf }: { "data-if"?: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  // The tab that was tapped takes the highlight at once, like in an app, not when its page is there.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  if (tapped && tapped.from !== pathname) setTapped(null);
  const current = tapped?.href ?? pathname;

  const barRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const fit = () => window.__fitTabs?.(bar);
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(bar);
    // Another font has other widths.
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      observer.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, []);

  const handleClick = (e: MouseEvent, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // opens in another tab or window
    setTapped(href === pathname ? null : { href, from: pathname });
  };

  return (
    <>
      <nav ref={barRef} className={styles.bar} aria-label={t("Pages")} data-tab-bar data-if={dataIf} suppressHydrationWarning>
        {MENU_ITEMS.map((item) => (
          // Not loaded ahead (no link on the site is: see `Link`). The tapped tab takes the highlight at once instead, and
          // shows a spinner if its page takes a moment.
          <Link
            key={item.slug}
            href={item.href}
            onClick={(e) => handleClick(e, item.href)}
            aria-current={pathname === item.href ? "page" : undefined}
            data-here={current === item.href || undefined}
            data-tour-tab={item.href}
            data-loading={tapped?.href === item.href || undefined}
          >
            <span className={styles.icon}>
              {item.icon}
              <span className={styles.spinner} data-spinner />
            </span>
            <span className={styles.title}>{t(item.title)}</span>
          </Link>
        ))}
      </nav>
      {/* Before anything is drawn, so that names that don't fit never show for a moment. */}
      <script dangerouslySetInnerHTML={{ __html: "window.__fitTabs&&__fitTabs(document.currentScript.previousElementSibling)" }} />
    </>
  );
}

export default TabBar;
