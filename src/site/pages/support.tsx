import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import { getI18n } from "@/i18n/server";
import { rich } from "@/i18n/rich";
import dynamic from "next/dynamic";
import { Link } from "@/i18n/navigation";

import styles from "./privacy.module.css";

import { msg } from "@/i18n/translate";
import { supportEmail } from "@/constants";

const Footer = dynamic(() => import("@/components/Footer"));

export const supportMetadata = (lang: Lang) =>
  pageMetadata(lang, "/support", {
    title: msg("Support · Pair Learner"),
    description: msg("How to get help with Pair Learner on iPhone, iPad, Mac and the web."),
  });

/** The public support page, which the App Store listing links to. */
export default function Support({ lang }: { lang: Lang }) {
  const { t } = getI18n(lang);
  return (
    <main className={styles.main}>
      <article className={styles.article}>
        <h1>{t("Support")}</h1>
        <p>
          {t("Pair Learner is made by one person, Andrey Rybakov. If something doesn’t work, you have a question, or you have an idea for the app, write to me and I’ll answer as soon as I can.")}
        </p>

        <section>
          <h2>{t("Email")}</h2>
          <p>
            <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
        </section>

        <section>
          <h2>{t("Elsewhere")}</h2>
          <ul>
            <li>
              <a href='https://www.linkedin.com/in/andrey-rybakov-webdev' target='_blank' rel='noopener noreferrer'>
                LinkedIn
              </a>
            </li>
            <li>
              <a href='https://github.com/RybakovWebDev' target='_blank' rel='noopener noreferrer'>
                GitHub
              </a>
            </li>
          </ul>
        </section>

        <section>
          <h2>{t("Your data")}</h2>
          <p>
            {rich(
              t("The <link>privacy policy</link> explains what Pair Learner stores and how to delete your words or your account."),
              { link: (text) => <Link href='/privacy'>{text}</Link> },
            )}
          </p>
          <p>
            {rich(
              t("The page <link>Delete your Pair Learner account</link> shows every way to delete the account, including by email if you can’t sign in."),
              { link: (text) => <Link href='/delete-account'>{text}</Link> },
            )}
          </p>
        </section>
      </article>
      <Footer />
    </main>
  );
}
