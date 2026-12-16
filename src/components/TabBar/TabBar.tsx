"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./TabBar.module.css";

import { MENU_ITEMS } from "@/constants";

/** The signed-in pages, as in the app: a bar at the bottom of a phone, within reach of the thumbs, and at the top of a
 * wider screen. */
function TabBar() {
  const pathname = usePathname();

  return (
    <nav className={styles.bar} aria-label='Pages' data-tab-bar>
      {MENU_ITEMS.map((item) => (
        <Link key={item.slug} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>
          {item.icon}
          {item.title}
        </Link>
      ))}
    </nav>
  );
}

export default TabBar;
