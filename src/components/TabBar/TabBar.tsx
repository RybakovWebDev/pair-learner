"use client";
import { MouseEvent, useState } from "react";
import { Link } from "@/i18n/navigation";
import { usePathname } from "@/i18n/navigation";

import styles from "./TabBar.module.css";

import { MENU_ITEMS } from "@/constants";
import { useI18n } from "@/i18n/I18n";
import { useTour } from "../Tour";

/** The signed-in pages, as in the app: a bar at the bottom of a phone, within reach of the thumbs, and at the top of a
 * wider screen. */
function TabBar({ "data-if": dataIf }: { "data-if"?: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  // Not loaded ahead while the tour runs: it goes to a page the moment the bar appears (the tour taken from the home
  // page), and a page that is being loaded ahead and opened at the same time came out empty on a slow connection.
  const isTouring = useTour().isActive;
  // The tab that was tapped takes the highlight at once, like in an app, not when its page is there.
  const [tapped, setTapped] = useState<{ href: string; from: string } | null>(null);
  if (tapped && tapped.from !== pathname) setTapped(null);
  const current = tapped?.href ?? pathname;

  const handleClick = (e: MouseEvent, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; // opens in another tab or window
    setTapped(href === pathname ? null : { href, from: pathname });
  };

  return (
    <nav className={styles.bar} aria-label={t("Pages")} data-tab-bar data-if={dataIf}>
      {MENU_ITEMS.map((item) => (
        // Loaded ahead, so a tap answers at once on a slow connection too. The pages hold nothing personal.
        <Link
          key={item.slug}
          href={item.href}
          prefetch={!isTouring}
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
  );
}

export default TabBar;
