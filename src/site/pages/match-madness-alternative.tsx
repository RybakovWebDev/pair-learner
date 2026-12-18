import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import dynamic from "next/dynamic";
import { Link } from "@/i18n/navigation";

import article from "./privacy.module.css";
import styles from "./match-madness-alternative.module.css";

import Demo from "@/components/Welcome/Demo";

import { getI18n } from "@/i18n/server";
import { rich } from "@/i18n/rich";
import { msg } from "@/i18n/translate";
import { MAX_PAIRS } from "@/utils/fileUtils";

const Footer = dynamic(() => import("@/components/Footer"));

export const matchMadnessMetadata = (lang: Lang) =>
  pageMetadata(lang, "/match-madness-alternative", {
    title: msg("Match Madness alternative with your own words · Pair Learner"),
    description:
      msg("Looking for an alternative to Duolingo’s Match Madness? Pair Learner is a free word matching game for your own custom word pairs and tags."),
  });

/** For people who search for Duolingo's Match Madness: what is the same here, what isn't, and the game to try. */
export default function MatchMadnessAlternative({ lang }: { lang: Lang }) {
  const { t } = getI18n(lang);
  return (
    <main className={article.main}>
      <article className={article.article}>
        <h1>{t("A Match Madness alternative with your own words")}</h1>
        <p>
          {t("Match Madness was easily my favorite mode in Duolingo: two columns of words and a timer. I wanted to practice the same way, but with my own custom words, so I created Pair Learner. It’s free and has no ads.")}
        </p>

        <div className={styles.demo}>
          <Demo />
        </div>

        <section>
          <h2>{t("What’s similar")}</h2>
          <ul>
            <li>{t("Two columns side by side. Tap a word, then its match.")}</li>
            <li>{t("Rounds against the clock, from 30 to 180 seconds long.")}</li>
            <li>{t("In endless mode, new pairs replace the ones you solve, so you can keep going as long as you want.")}</li>
          </ul>
        </section>

        <section>
          <h2>{t("What’s different")}</h2>
          <ul>
            <li>
              {t("You play with custom word pairs you add yourself, in any language, or with any other facts that come in pairs.")}
            </li>
            <li>{t("You can add pairs one by one, or import up to {count} at once from a CSV or Excel file.", { count: MAX_PAIRS })}</li>
            <li>
              {t("You can add custom tags to your pairs, such as “Food” or “Spanish”, and practice only the tags you pick.")}
            </li>
            <li>{t("You can play with 3 to 8 rows, and turn the timer off.")}</li>
            <li>{t("There are no hearts, leagues, levels or energy, and nothing to pay for.")}</li>
          </ul>
        </section>

        <section>
          <h2>{t("Can I use my Duolingo words?")}</h2>
          <p>
            {t("Yes, if you have them as a list. Put each word and its translation side by side in a spreadsheet, save it as CSV or Excel, and import it. Pair Learner doesn’t connect to your Duolingo account.")}
          </p>
        </section>

        <section>
          <h2>{t("How to start")}</h2>
          <p>
            {rich(
              t(
                "The game above is a demo with preset word pairs. To use your own words, start without an account or sign in on the <link>home page</link>. A free account keeps your words on all your devices.",
              ),
              { link: (text) => <Link href='/'>{text}</Link> },
            )}
          </p>
        </section>

        <p className={article.updated}>
          {t("Pair Learner is an independent project by Andrey Rybakov. It isn’t affiliated with or endorsed by Duolingo. Duolingo is a trademark of Duolingo, Inc.")}
        </p>
      </article>
      <Footer />
    </main>
  );
}
