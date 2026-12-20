"use client";
import { Link } from "@/i18n/navigation";
import { Navigation, Play } from "react-feather";

import styles from "./Welcome.module.css";

import AccountDeletedNotice from "./AccountDeletedNotice";
import BeatingHeart from "./BeatingHeart";
import Demo from "./Demo";
import Features from "./Features";
import Questions from "./Questions";
import Auth from "../Auth";
import authStyles from "../Auth/Auth.module.css";
import ModeComparison from "../ModeComparison";
import StartLocal from "../StartLocal";
import { useTour } from "../Tour";

import { donationLinks } from "@/constants";
import { useLibrary } from "@/contexts/LibraryContext";
import { useUserContext } from "@/contexts/UserContext";
import { onlyIf } from "@/utils/onlyIf";
import { useI18n } from "@/i18n/I18n";

/** The home page: what this is and the way in, with the game to try beside it, then what else there is. Everything starts
 * at the left of its card. */
function Welcome() {
  const { t } = useI18n();
  const { user } = useUserContext();
  // With a library (an account's, or this browser's) the way in is "Start learning"; without one, both ways to start.
  const { mode, loading, isPreview } = useLibrary();
  // The tour taken from here before choosing shows the pages for a while: this page stays as it was meanwhile.
  const hasLibrary = mode !== null && !isPreview;
  const isLocal = hasLibrary && mode === "local";
  const tour = useTour();

  // "Take the tour first", as in the app: a look around that needs no account and changes nothing. It starts here with
  // the demo. Someone without a library comes back here after it; someone using this browser's goes on to Learn.
  const tourButton = (
    <div className={styles.tourFirst}>
      <p>{t("Want to see how it works?")}</p>
      <button
        type='button'
        className={authStyles.openButton}
        onClick={() => tour.start({ withDemo: true, returnTo: hasLibrary ? "/learn" : "/" })}
      >
        <Navigation size={18} />
        {t("Take the tour first")}
      </button>
    </div>
  );

  return (
    <div className={styles.page}>
      {!user && <AccountDeletedNotice />}

      <div className={styles.top}>
        <div className={styles.intro}>
          {/* In parts, as in the app: each language has its own order, underlined word and comma ("Memorize " is empty where
              the verb comes last). */}
          <h1 aria-label={t("Memorize anything, your way.")}>
            <span className={styles.firstLine} aria-hidden='true'>
              {t("Memorize ")}
              <span className={styles.underlined}>{t("anything")}</span>
              {t("headline.comma")}
            </span>
            <br />
            <span aria-hidden='true'>{t("your way.")}</span>
          </h1>
          <p>{t("Make your own word pairs in any language, or of any facts, and learn them with a quick matching game.")}</p>
          {/* The way in, as on the app's home page: one raised button, and the tour for a look around first. Signing in
              is in the header and further down. Someone with an account has the button on a wide screen only, and no
              tour here (theirs is in Settings); on a phone they have the tab bar. */}
          {(hasLibrary || loading) && (
            <div
              className={styles.wayIn}
              data-if={onlyIf("signed-in", !hasLibrary)}
              data-who={user ? "account" : loading ? "unknown" : "local"}
            >
              {/* Without an account it says again, every time, where the words are kept, as "Start now" does. */}
              {user || loading ? (
                <Link href='/learn'>
                  <Play size={24} />
                  {t("Start learning")}
                </Link>
              ) : (
                <StartLocal look='plain' text={t("Start learning")} icon={<Play size={24} />} />
              )}
              {!user && tourButton}
            </div>
          )}
          {!hasLibrary && (
            <div className={styles.wayIn} data-if={onlyIf("signed-out", loading)}>
              <StartLocal look='plain' text={t("Start now")} icon={<Play size={24} />} />
              {tourButton}
            </div>
          )}
        </div>
        <Demo />
      </div>

      <Features />

      {/* The two ways to keep words, compared (the app's home page has the same). Not for someone with an account. */}
      {!user && (
        // Until it's known who this is, it's there for anyone without an account, with the button for each: in "Local
        // only" it came a moment later, and everything below it moved down (2026-12-19).
        <section className={styles.start} aria-labelledby='start-title' data-if={loading ? "no-account" : undefined}>
          <h2 id='start-title'>{t("Practice with your own words")}</h2>
          <ModeComparison
            localAction={
              mode === "local" ? (
                <StartLocal look='wide' text={t("Start learning")} icon={<Play size={20} />} />
              ) : loading ? (
                <>
                  <div style={{ display: "contents" }} data-if='local'>
                    <StartLocal look='wide' text={t("Start learning")} icon={<Play size={20} />} />
                  </div>
                  <div style={{ display: "contents" }} data-if='signed-out'>
                    <StartLocal look='wide' />
                  </div>
                </>
              ) : (
                <StartLocal look='wide' />
              )
            }
            cloudAction={<Auth openButtonText={t("Sign in or register")} look='wide' />}
          />
        </section>
      )}

      <section className={styles.free} aria-labelledby='free-title'>
        <BeatingHeart>
          <div>
            <h2 id='free-title'>{t("Free, with no ads")}</h2>
            <p>{t("Every feature is included. Donations are optional.")}</p>
          </div>
        </BeatingHeart>
        <div>
          <p>{t("If you enjoy Pair Learner, you can support me with a donation.")}</p>
          <div className={styles.donate}>
            <a href={donationLinks.paypal} target='_blank' rel='noopener noreferrer'>
              PayPal
            </a>
            <a href={donationLinks.kofi} target='_blank' rel='noopener noreferrer'>
              Ko-Fi
            </a>
          </div>
        </div>
      </section>

      <Questions />

      {/* The pages for people who come from a search, named by their headings. Here and not in the footer, which is on the
          game's pages too: who plays already has no need for them. */}
      <nav className={styles.more} aria-labelledby='more-title'>
        <h2 id='more-title'>{t("Word lists and comparisons")}</h2>
        <ul>
          <li>
            <Link href='/everyday-words'>{t("Everyday German: 200 words in a game and a list")}</Link>
          </li>
          <li>
            <Link href='/vocabulary-list-game'>{t("Play your own vocabulary list as a game")}</Link>
          </li>
          <li>
            <Link href='/ai-vocabulary-list'>{t("Get a vocabulary list from an AI assistant")}</Link>
          </li>
          <li>
            <Link href='/match-madness-alternative'>{t("A Match Madness alternative with your own words")}</Link>
          </li>
        </ul>
      </nav>
    </div>
  );
}

export default Welcome;
