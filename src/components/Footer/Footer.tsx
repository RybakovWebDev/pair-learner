"use client";
import { Link } from "@/i18n/navigation";
import { SOCIAL_LINKS } from "@/constants";
import styles from "./Footer.module.css";

import { useRefsContext } from "@/contexts/RefsContext";
import { useCurrentYear } from "@/hooks/useCurrentYear";
import ExternalLinkIcon from "../ExternalLinkIcon";
import { useI18n } from "@/i18n/I18n";

function Footer() {
  const { t } = useI18n();
  const { footerRef } = useRefsContext();

  const currentYear = useCurrentYear();

  return (
    <footer className={styles.wrapper}>
      <div className={styles.iconsWrapper}>
        {SOCIAL_LINKS.map((l) => {
          return (
            <ExternalLinkIcon ariaLabel={t(l.ariaLabelText)} key={l.slug} link={l.href}>
              {l.icon}
            </ExternalLinkIcon>
          );
        })}
      </div>
      <p className={styles.legal}>
        <Link href='/privacy'>{t("Privacy policy")}</Link>
        {` · `}
        <Link href='/support'>{t("Support")}</Link>
      </p>
      <p ref={footerRef}>
        © <time dateTime={currentYear}>{currentYear}</time> Andrey Rybakov
      </p>
    </footer>
  );
}

export default Footer;
