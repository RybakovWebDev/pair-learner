import dynamic from "next/dynamic";
import Link from "next/link";

import styles from "../privacy/page.module.css";

import { supportEmail } from "@/constants";

const Footer = dynamic(() => import("@/components/Footer"));

export const metadata = {
  title: "Support · Pair Learner",
  description: "How to get help with Pair Learner on iPhone, iPad, Mac and the web.",
  alternates: { canonical: "/support" },
};

/** The public support page, which the App Store listing links to. */
export default function Support() {
  return (
    <main className={styles.main}>
      <article className={styles.article}>
        <h1>Support</h1>
        <p>
          Pair Learner is made by one person, Andrey Rybakov. If something doesn’t work, you have a question, or you
          have an idea for the app, write to me and I’ll answer as soon as I can.
        </p>

        <section>
          <h2>Email</h2>
          <p>
            <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
        </section>

        <section>
          <h2>Elsewhere</h2>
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
          <h2>Your data</h2>
          <p>
            The <Link href='/privacy'>privacy policy</Link> explains what Pair Learner stores and how to delete your
            words or your account.
          </p>
        </section>
      </article>
      <Footer />
    </main>
  );
}
