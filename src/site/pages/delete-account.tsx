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

export const deleteAccountMetadata = (lang: Lang) =>
  pageMetadata(lang, "/delete-account", {
    title: msg("Delete your account · Pair Learner"),
    description: msg("How to delete your Pair Learner account and everything in it: in the app, on the website or by email."),
  });

/** How to delete an account, also without the app or signing in. Google Play asks for this page and links to it. The
 * buttons it quotes are the ones on the Account page (tests/unit/i18n.test.ts checks their names in every language). */
export default function DeleteAccountPage({ lang }: { lang: Lang }) {
  const { t } = getI18n(lang);
  return (
    <main className={styles.main}>
      <article className={styles.article}>
        <h1>{t("Delete your Pair Learner account")}</h1>
        <p>
          {t("You can delete your Pair Learner account and everything in it at any time. You don’t need the app for it.")}
        </p>

        <section>
          <h2>{t("In the app")}</h2>
          <p>{t("Open Account and tap “Delete my account”. You can choose to keep your words on your device.")}</p>
        </section>

        <section>
          <h2>{t("On this website")}</h2>
          <p>
            {rich(t("Sign in, open <link>Account</link> and choose “Delete my account”."), {
              link: (text) => <Link href='/account'>{text}</Link>,
            })}
          </p>
        </section>

        <section>
          <h2>{t("By email")}</h2>
          <p>
            {rich(
              t("If you can’t sign in, write to <link>{email}</link> from the email address of your account and ask me to delete it. I may ask you to confirm that the account is yours. I’ll delete it within 30 days and tell you when it’s done.", {
                email: supportEmail,
              }),
              { link: (text) => <a href={`mailto:${supportEmail}`}>{text}</a> },
            )}
          </p>
        </section>

        <section>
          <h2>{t("What is deleted")}</h2>
          <p>
            {t("Your email address, your account ID, all your word pairs and tags, and the name and picture link if you signed in with Google. This can’t be undone.")}
          </p>
        </section>

        <section>
          <h2>{t("What stays for a while")}</h2>
          <p>
            {t("Our encrypted backups are deleted after about 90 days. Words you kept on a device stay there until you delete them.")}
          </p>
        </section>

        <section>
          <h2>{t("Only want to delete your words?")}</h2>
          <p>{t("Open Account and choose “Delete all word pairs” or “Delete all tags”. Your account stays.")}</p>
        </section>
      </article>
      <Footer />
    </main>
  );
}
