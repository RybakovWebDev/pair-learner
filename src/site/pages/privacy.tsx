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

export const privacyMetadata = (lang: Lang) =>
  pageMetadata(lang, "/privacy", {
    title: msg("Privacy policy · Pair Learner"),
    description: msg("What data Pair Learner handles in the app and on the web, and how to delete it."),
  });

/** What is collected with each way of using Pair Learner: local (app only), email, Apple, Google. As in the app. */
const COLLECTED: [string, boolean, boolean, boolean, boolean][] = [
  [msg("Word pairs and tags"), false, true, true, true],
  [msg("Email address"), false, true, true, true],
  [msg("Account ID"), false, true, true, true],
  [msg("Connection details, such as your IP address"), false, true, true, true],
  [msg("Sign-in ID from Apple or Google"), false, false, true, true],
  [msg("Name and link to profile picture"), false, false, false, true],
  [msg("Extra data collected by Google, see below"), false, false, false, true],
];

/** The public privacy policy for the website and the app (iPhone, iPad, Mac and Android). The apps show their own version of it offline. */
export default function Privacy({ lang }: { lang: Lang }) {
  const { t } = getI18n(lang);
  const updated = new Date("2026-12-23T12:00:00Z");
  return (
    <main className={styles.main}>
      <article className={styles.article}>
        <header>
          <h1>{t("Privacy policy")}</h1>
          <p className={styles.updated}>
            {rich(
              t("Pair Learner for iPhone, iPad, Mac and Android, and the pairlearner.app website. Last updated <date>{date}</date>.", {
                date: updated.toLocaleDateString(lang === "en" ? "en-GB" : lang, { day: "numeric", month: "long", year: "numeric" }),
              }),
              { date: (text) => <time dateTime='2026-12-23'>{text}</time> },
            )}
          </p>
        </header>

        <p>
          {t("You can use the Pair Learner app and website without an account. In Local only mode, your words and tags stay on your device, and on the website in that browser. They aren’t sent to me or to a server. Android’s own backup can keep a copy of them in your Google Account, unless you turn that off.")}
        </p>

        <section>
          <h2 id='collected'>{t("What each option collects")}</h2>
          <table className={styles.table} aria-labelledby='collected'>
            <thead>
              <tr>
                <td />
                {[t("Local"), t("Email"), "Apple", "Google"].map((option) => (
                  <th key={option} scope='col'>
                    {option}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COLLECTED.map(([data, ...options]) => (
                <tr key={data}>
                  <th scope='row'>{t(data)}</th>
                  {options.map((isCollected, index) => (
                    <td key={index} className={isCollected ? undefined : styles.no}>
                      {isCollected ? t("Yes") : t("No")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            {t("Local means using the app or the website without an account. With Apple, you can hide your email address.")}
          </p>
        </section>

        <section>
          <h2>{t("If you use Google sign-in")}</h2>
          <p>
            {t("In the iPhone, iPad and Mac app, Google sign-in uses Google’s own software, which is part of the app. It contacts Google only when you choose to sign in with Google. Google says this software may then collect your phone number, approximate location, a device ID and usage data, for sign-in and analytics. Pair Learner doesn’t ask for any of this and doesn’t receive it. It’s the reason these appear in the app’s App Store privacy details. To avoid it, use the app without an account, or sign in with Apple or by email.")}
          </p>
          <p>
            {t("On Android, Google sign-in uses Google’s own software on your phone. Pair Learner starts it only when you choose to sign in with Google. Google’s privacy policy covers what Google does with it. Pair Learner receives only what is described in this policy.")}
          </p>
          <p>
            {t("The website’s sign-in page loads its Google button from Google. Google can then see connection details such as your IP address, and may use cookies, even if you sign in another way.")}
          </p>
        </section>

        <section>
          <h2>{t("On your device")}</h2>
          <p>
            {t("The app saves your library and settings on your device. Your device backups may include them. If you import a spreadsheet, the app reads it on your device and never uploads the file itself.")}
          </p>
        </section>

        <section>
          <h2>{t("Android’s backup")}</h2>
          <p>
            {t("If backup is on in your phone’s settings, Android saves your app settings and the words you use without an account in your Google Account. This copy goes to Google. I don’t receive it and can’t see it. On Android 9 and later, it is encrypted with your screen lock, if you have one. To leave your words out, turn off “Back up my words” in Settings. The next backup then replaces the earlier one. When you move to a new phone, Android can also copy your words directly from the old one, even if this is off. Your sign-in and the words in a Pair Learner account are never part of the backup.")}
          </p>
        </section>

        <section>
          <h2>{t("If you sign in")}</h2>
          <p>
            {t("Pair Learner uses Supabase to manage your account and sync your library across devices. Supabase stores your email address, account ID, word pairs and tags. In the app, if your account is empty, your local library can upload automatically when you sign in, and a copy stays on your device so you can practice offline. On the website, words you saved without an account are added to your account only if you choose to combine them.")}
          </p>
        </section>

        <section>
          <h2>{t("Sign-in and privacy")}</h2>
          <p>
            {t("If you sign in with Apple or Google, they share an identifier and may share your email address. Google also shares the name and profile picture link from your Google account. They are stored with your account, and Pair Learner doesn’t show or use them. Service providers may process connection details such as your IP address to run the service. Pair Learner doesn’t use your words for advertising or track you across apps and websites.")}
          </p>
        </section>

        <section>
          <h2>{t("On the website")}</h2>
          <p>
            {t("The website is hosted by Vercel. It stores cookies that keep you signed in and remember your color theme, language and whether you use it without an account, and keeps your game settings in your browser. Without an account, your words and tags are kept in your browser’s own storage on your device. It counts visits with Vercel Web Analytics, which doesn’t use cookies and doesn’t identify you.")}
          </p>
        </section>

        <section>
          <h2>{t("Clear your library")}</h2>
          <p>
            {t("In Account, choose “Delete all word pairs” and “Delete all tags” to clear both. In the app, do this while signed in and let sync finish to clear your synced library. This keeps your account.")}
          </p>
        </section>

        <section>
          <h2>{t("Delete your account")}</h2>
          <p>
            {t("In the app, while signed in, open Account and tap “Delete my account”. Choose “Delete account and all words” to remove your account and synced library, including the copy on your device. To keep a local copy, choose “Delete account, keep words on this iPhone” (or iPad, or Mac) instead. If you linked Apple, in the iPhone, iPad and Mac app you can confirm with Apple to disconnect it or follow the steps to disconnect it yourself.")}
          </p>
          <p>
            {t("On Android, the option to keep a local copy is called “Delete account, keep words on this phone”. If you linked Apple, the app shows how to disconnect it yourself.")}
          </p>
          <p>
            {t("On the website, open Account and choose “Delete my account”. This removes your account with all its words and tags. If you linked Apple, the page shows how to disconnect it yourself.")}
          </p>
          <p>
            {rich(
              t("The page <link>Delete your Pair Learner account</link> shows every way to delete the account, including by email if you can’t sign in."),
              { link: (text) => <Link href='/delete-account'>{text}</Link> },
            )}
          </p>
        </section>

        <section>
          <h2>{t("How long your data is kept")}</h2>
          <p>
            {t("Your synced data stays in your account until you delete it or close the account. Signing out or removing the app doesn’t delete your account. If you keep a copy on your device when you sign out, changes you make may sync when you sign back in. Copies on other devices and in backups may remain after deletion. Encrypted backups are kept with a separate storage provider. Our own backups are deleted after about 90 days.")}
          </p>
        </section>

        <section>
          <h2>{t("Contact")}</h2>
          <p>
            {t("I’m Andrey Rybakov, the developer behind Pair Learner. You’re welcome to email me for any of these reasons:")}
          </p>
          <ul>
            <li>{t("You have a question about privacy.")}</li>
            <li>{t("You’d like a copy of your data.")}</li>
            <li>{t("You’d like me to delete your data.")}</li>
            <li>{t("You want to withdraw your consent.")}</li>
          </ul>
          <p>{t("I use your email address and message to respond to your request.")}</p>
          <p>
            <a href={`mailto:${supportEmail}`}>{supportEmail}</a> · <Link href='/support'>{t("Support")}</Link>
          </p>
        </section>
      </article>
      <Footer />
    </main>
  );
}
