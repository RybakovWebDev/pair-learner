import dynamic from "next/dynamic";
import Link from "next/link";

import styles from "./page.module.css";

import { supportEmail } from "@/constants";

const Footer = dynamic(() => import("@/components/Footer"));

export const metadata = {
  title: "Privacy policy · Pair Learner",
  description: "What data Pair Learner handles on the iPhone and on the web, and how to delete it.",
};

/** The public privacy policy for the website and the iPhone app. The app shows the same text offline. */
export default function Privacy() {
  return (
    <main className={styles.main}>
      <article className={styles.article}>
        <header>
          <h1>Privacy policy</h1>
          <p className={styles.updated}>
            Pair Learner for iPhone and the pairlearner.app website. Last updated <time dateTime='2026-12-14'>14 December 2026</time>.
          </p>
        </header>

        <p>
          You can use Pair Learner on an iPhone without an account. In Local only mode, your words and tags stay on your
          iPhone. The app doesn’t send them to me or to a server.
        </p>

        <section>
          <h2>On your iPhone</h2>
          <p>
            Pair Learner saves your library and settings on your device. Your iPhone backups may include them. If you
            import a spreadsheet, the app reads it on your phone and never uploads the file itself.
          </p>
        </section>

        <section>
          <h2>If you sign in</h2>
          <p>
            Pair Learner uses Supabase to manage your account and sync your library across devices. Supabase stores your
            email address, account ID, word pairs and tags. On the iPhone, if your account is empty, your local library
            can upload automatically when you sign in, and a copy stays on your iPhone so you can practice offline. The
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
            The website is hosted by Vercel. It stores cookies that keep you signed in and remember your colour theme.
            It counts visits with Vercel Web Analytics, which doesn’t use cookies and doesn’t identify you.
          </p>
        </section>

        <section>
          <h2>Clear your library</h2>
          <p>
            In Account, choose “Delete all word pairs” and “Delete all tags” to clear both. In the iPhone app, do this
            while signed in and let sync finish to clear your synced library. This keeps your account.
          </p>
        </section>

        <section>
          <h2>Delete your account</h2>
          <p>
            In the iPhone app, while signed in, open Account and tap “Delete my account”. Choose “Delete account and all
            words” to remove your account and synced library, including the copy on your iPhone. To keep a local copy,
            choose “Delete account, keep words on this iPhone” instead. If you linked Apple, you can confirm with Apple
            to disconnect it or follow the steps to disconnect it yourself. If you only use the website, email me and I
            will delete your account.
          </p>
        </section>

        <section>
          <h2>How long your data is kept</h2>
          <p>
            Your synced data stays in your account until you delete it or close the account. Signing out or removing the
            app doesn’t delete your account. If you keep a copy on your iPhone when you sign out, changes you make may
            sync when you sign back in. Copies on other devices and in backups may remain after deletion.
          </p>
        </section>

        <section>
          <h2>Contact</h2>
          <p>
            I’m Andrey Rybakov, the developer behind Pair Learner. You’re welcome to email me for any of these reasons.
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
