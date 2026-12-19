"use client";
import { Link } from "@/i18n/navigation";
import { usePathname } from "@/i18n/navigation";

import styles from "./Header.module.css";

import Auth from "../Auth";
import DarkmodeToggle from "../DarkmodeToggle";
import LanguageMenu from "../LanguageMenu";
import TabBar from "../TabBar";

import { MENU_ITEMS } from "@/constants";
import { useRefsContext } from "@/contexts/RefsContext";
import { useLibrary } from "@/contexts/LibraryContext";
import { useUserContext } from "@/contexts/UserContext";
import { onlyIf } from "@/utils/onlyIf";
import { useI18n } from "@/i18n/I18n";

function Header() {
  const { t } = useI18n();
  const { headerRef } = useRefsContext();
  const { user, loading } = useUserContext();
  // The tab bar is there with a library: an account's or this browser's ("Local only").
  const { mode, loading: libraryLoading } = useLibrary();
  const hasLibrary = mode !== null;
  const pathname = usePathname();
  // On a phone these pages start with their own title, as in the app: the name and the theme button have no place there.
  const isTab = MENU_ITEMS.some((item) => item.href === pathname);
  const tab = !isTab ? undefined : hasLibrary ? "yes" : libraryLoading ? "if-signed-in" : undefined;

  return (
    <header ref={headerRef} className={styles.header} data-tab={tab}>
      <Link href='/' className={styles.name}>
        Pair Learner
      </Link>
      {(hasLibrary || libraryLoading) && <TabBar data-if={onlyIf("signed-in", !hasLibrary)} />}
      <div className={styles.end}>
        <LanguageMenu look='icon' />
        <DarkmodeToggle />
        {/* Until it's known who this is, the button is there unless there's a sign-in cookie: in "Local only" the space
            stayed empty, and it came a moment later, moving the buttons beside it (2026-12-19). */}
        {!user && (
          <div className={styles.signIn} data-if={loading ? "no-account" : undefined}>
            <Auth openButtonText={t("Sign in")} />
          </div>
        )}
      </div>
    </header>
  );
}

export default Header;
