import dynamic from "next/dynamic";
import Link from "next/link";

import article from "../privacy/page.module.css";
import styles from "./page.module.css";

import Demo from "@/components/Welcome/Demo";

import { grouped, MAX_PAIRS } from "@/utils/fileUtils";

const Footer = dynamic(() => import("@/components/Footer"));

export const metadata = {
  title: "Match Madness alternative with your own words · Pair Learner",
  description:
    "Looking for an alternative to Duolingo’s Match Madness? Pair Learner is a free word matching game for your own custom word pairs and tags.",
  alternates: { canonical: "/match-madness-alternative" },
};

/** For people who search for Duolingo's Match Madness: what is the same here, what isn't, and the game to try. */
export default function MatchMadnessAlternative() {
  return (
    <main className={article.main}>
      <article className={article.article}>
        <h1>A Match Madness alternative with your own words</h1>
        <p>
          Match Madness was easily my favorite mode in Duolingo: two columns of words and a timer. I wanted to practice
          the same way, but with my own custom words, so I made Pair Learner. It’s free and has no ads.
        </p>

        <div className={styles.demo}>
          <Demo />
        </div>

        <section>
          <h2>What’s similar</h2>
          <ul>
            <li>Two columns side by side. Tap a word, then its match.</li>
            <li>Rounds against the clock, from 30 to 180 seconds long.</li>
            <li>In endless mode, new pairs replace the ones you solve, so you can keep going as long as you want.</li>
          </ul>
        </section>

        <section>
          <h2>What’s different</h2>
          <ul>
            <li>
              You play with custom word pairs you add yourself, in any language, or with any other facts that come in
              pairs.
            </li>
            <li>
              You can add pairs one by one, or import up to {grouped(MAX_PAIRS)} at once from a CSV or Excel file.
            </li>
            <li>
              You can add custom tags to your pairs, such as “Food” or “Spanish”, and practice only the tags you pick.
            </li>
            <li>You can play with 3 to 8 rows, and turn the timer off.</li>
            <li>There are no hearts, leagues, levels or energy, and nothing to pay for.</li>
          </ul>
        </section>

        <section>
          <h2>Can I use my Duolingo words?</h2>
          <p>
            Yes, if you have them as a list. Put each word and its translation side by side in a spreadsheet, save it as
            CSV or Excel, and import it. Pair Learner doesn’t connect to your Duolingo account.
          </p>
        </section>

        <section>
          <h2>How to start</h2>
          <p>
            The game above is a demo with preset word pairs. To use your own words, sign in or register on the{" "}
            <Link href='/'>home page</Link>. An account is free and keeps your words on all your devices.
          </p>
        </section>

        <p className={article.updated}>
          Pair Learner is an independent project by Andrey Rybakov. It isn’t affiliated with or endorsed by Duolingo.
          Duolingo is a trademark of Duolingo, Inc.
        </p>
      </article>
      <Footer />
    </main>
  );
}
