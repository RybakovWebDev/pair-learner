import dynamic from "next/dynamic";
import Link from "next/link";

import styles from "./page.module.css";

import { supportEmail } from "@/constants";

const Footer = dynamic(() => import("@/components/Footer"));

export const metadata = {
  title: "Privacy policy · Pair Learner",
  description: "What data Pair Learner handles in the app and on the web, and how to delete it.",
  alternates: { canonical: "/privacy" },
};

/** What is collected with each way of using Pair Learner: local (app only), email, Apple, Google. As in the app. */
const COLLECTED: [string, boolean, boolean, boolean, boolean][] = [
  ["Word pairs and tags", false, true, true, true],
  ["Email address", false, true, true, true],
  ["Account ID", false, true, true, true],
  ["Connection details, such as your IP address", false, true, true, true],
  ["Sign-in ID from Apple or Google", false, false, true, true],
  ["Name and link to profile picture", false, false, false, true],
  ["Extra data collected by Google, see below", false, false, false, true],
];

/** The public privacy policy for the website and the app (iPhone, iPad and Mac). The app shows the same text offline. */
export default function Privacy() {
  return (
    <main className={styles.main}>
      <article className={styles.article}>
        <header>
          <h1>Privacy policy</h1>
          <p className={styles.updated}>
            Pair Learner for iPhone, iPad and Mac, and the pairlearner.app website. Last updated{" "}
            <time dateTime='2026-12-18'>18 December 2026</time>.
          </p>
        </header>

        <p>
          You can use the Pair Learner app without an account. In Local only mode, your words and tags stay on your
          device. The app doesn’t send them to me or to a server.
        </p>

        <section>
          <h2 id='collected'>What each option collects</h2>
          <table className={styles.table} aria-labelledby='collected'>
            <thead>
              <tr>
                <td />
                {["Local", "Email", "Apple", "Google"].map((option) => (
                  <th key={option} scope='col'>
                    {option}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COLLECTED.map(([data, ...options]) => (
                <tr key={data}>
                  <th scope='row'>{data}</th>
                  {options.map((isCollected, index) => (
                    <td key={index} className={isCollected ? undefined : styles.no}>
                      {isCollected ? "Yes" : "No"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Local means using the app without an account. The website always needs an account. With Apple, you can hide
            your email address.
          </p>
        </section>

        <section>
          <h2>If you use Google sign-in</h2>
          <p>
            In the app, Google sign-in uses Google’s own software, which is part of the app. It contacts Google only when
            you choose to sign in with Google. Google says this software may then collect your phone number, approximate
            location, a device ID and usage data, for sign-in and analytics. Pair Learner doesn’t ask for any of this and
            doesn’t receive it. It’s the reason these appear in the app’s App Store privacy details. To avoid it, use the
            app without an account, or sign in with Apple or by email.
          </p>
          <p>
            The website’s sign-in page loads its Google button from Google. Google can then see connection details such as
            your IP address, and may use cookies, even if you sign in another way.
          </p>
        </section>

        <section>
          <h2>On your device</h2>
          <p>
            The app saves your library and settings on your device. Your device backups may include them. If you
            import a spreadsheet, the app reads it on your device and never uploads the file itself.
          </p>
        </section>

        <section>
          <h2>If you sign in</h2>
          <p>
            Pair Learner uses Supabase to manage your account and sync your library across devices. Supabase stores your
            email address, account ID, word pairs and tags. In the app, if your account is empty, your local library
            can upload automatically when you sign in, and a copy stays on your device so you can practice offline. The
            website always needs an account.
          </p>
        </section>

        <section>
          <h2>Sign-in and privacy</h2>
          <p>
            If you sign in with Apple or Google, they share an identifier and may share your email address. Google also shares the name and profile picture link from your Google account. They are stored with your account, and Pair Learner doesn’t show or use them. Service
            providers may process connection details such as your IP address to run the service. Pair Learner doesn’t
            use your words for advertising or track you across apps and websites.
          </p>
        </section>

        <section>
          <h2>On the website</h2>
          <p>
            The website is hosted by Vercel. It stores cookies that keep you signed in and remember your colour theme, and keeps your game settings in your browser.
            It counts visits with Vercel Web Analytics, which doesn’t use cookies and doesn’t identify you.
          </p>
        </section>

        <section>
          <h2>Clear your library</h2>
          <p>
            In Account, choose “Delete all word pairs” and “Delete all tags” to clear both. In the app, do this
            while signed in and let sync finish to clear your synced library. This keeps your account.
          </p>
        </section>

        <section>
          <h2>Delete your account</h2>
          <p>
            In the app, while signed in, open Account and tap “Delete my account”. Choose “Delete account and all
            words” to remove your account and synced library, including the copy on your device. To keep a local copy,
            choose “Delete account, keep words on this iPhone” (or iPad, or Mac) instead. If you linked Apple, you can confirm with Apple
            to disconnect it or follow the steps to disconnect it yourself.
          </p>
          <p>
            On the website, open Account and choose “Delete my account”. This removes your account with all its words
            and tags. If you linked Apple, the page shows how to disconnect it yourself.
          </p>
        </section>

        <section>
          <h2>How long your data is kept</h2>
          <p>
            Your synced data stays in your account until you delete it or close the account. Signing out or removing the
            app doesn’t delete your account. If you keep a copy on your device when you sign out, changes you make may
            sync when you sign back in. Copies on other devices and in backups may remain after deletion. Encrypted backups
            are kept with a separate storage provider. Our own backups are deleted after about 90 days.
          </p>
        </section>

        <section>
          <h2>Contact</h2>
          <p>
            I’m Andrey Rybakov, the developer behind Pair Learner. You’re welcome to email me for any of these reasons:
          </p>
          <ul>
            <li>You have a question about privacy.</li>
            <li>You’d like a copy of your data.</li>
            <li>You’d like me to delete your data.</li>
            <li>You want to withdraw your consent.</li>
          </ul>
          <p>I use your email address and message to respond to your request.</p>
          <p>
            <a href={`mailto:${supportEmail}`}>{supportEmail}</a> · <Link href='/support'>Support</Link>
          </p>
        </section>
      </article>
      <Footer />
    </main>
  );
}
