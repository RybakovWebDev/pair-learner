"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

import styles from "./Header.module.css";

import Auth from "../Auth";
import DarkmodeToggle from "../DarkmodeToggle";
import Spinner from "../Spinner";
import TabBar from "../TabBar";

import { MENU_ITEMS } from "@/constants";
import { useRefsContext } from "@/contexts/RefsContext";
import { useUserContext } from "@/contexts/UserContext";
import { onlyIf } from "@/utils/onlyIf";

function Header() {
  const { headerRef } = useRefsContext();
  const { user, loading } = useUserContext();
  const pathname = usePathname();
  // On a phone these pages start with their own title, as in the app: the name and the theme button have no place there.
  const isTab = MENU_ITEMS.some((item) => item.href === pathname);
  const tab = !isTab ? undefined : user ? "yes" : loading ? "if-signed-in" : undefined;

  return (
    <header ref={headerRef} className={styles.header} data-tab={tab}>
      <Link href='/' className={styles.name}>
        Pair Learner
      </Link>
      {(user || loading) && <TabBar data-if={onlyIf("signed-in", !user)} />}
      <div className={styles.end}>
        <DarkmodeToggle />
        {!user &&
          (loading ? (
            <div data-if={onlyIf("signed-out", true)}>
              <Spinner margin='0' height='30px' width='30px' borderWidth='2px' />
            </div>
          ) : (
            <Auth openButtonText='Sign in' />
          ))}
      </div>
    </header>
  );
}

export default Header;
