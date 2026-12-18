"use client";
import { Link } from "@/i18n/navigation";
import { Play } from "react-feather";

import styles from "./Welcome.module.css";

import AccountDeletedNotice from "./AccountDeletedNotice";
import BeatingHeart from "./BeatingHeart";
import Demo from "./Demo";
import Features from "./Features";
import Questions from "./Questions";
import Auth from "../Auth";

import { donationLinks } from "@/constants";
import { useUserContext } from "@/contexts/UserContext";
import { onlyIf } from "@/utils/onlyIf";
import { useI18n } from "@/i18n/I18n";
import { msg } from "@/i18n/translate";

const SIGN_IN = msg("Sign in or register to start");

/** The home page: what this is and the way in, with the game to try beside it, then what else there is. Everything starts
 * at the left of its card. */
function Welcome() {
  const { t } = useI18n();
  const { user, loading } = useUserContext();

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
          {/* Only on a wide screen: on a phone the demo comes first, and the card further down has the button. */}
          {(user || loading) && (
            <div className={styles.wayIn} data-if={onlyIf("signed-in", !user)}>
              <Link href='/learn'>
                <Play size={24} />
                {t("Start learning")}
              </Link>
            </div>
          )}
          {!user && (
            <div className={styles.wayIn} data-if={onlyIf("signed-out", loading)}>
              <Auth openButtonText={t(SIGN_IN)} look='plain' />
            </div>
          )}
        </div>
        <Demo />
      </div>

      <Features />

      {!user && (
        <section className={styles.start} aria-labelledby='start-title' data-if={onlyIf("signed-out", loading)}>
          <div>
            <h2 id='start-title'>{t("Practice with your own words")}</h2>
            <p>{t("With a free account, your words are saved to the cloud, for this website and your other devices.")}</p>
          </div>
          <Auth openButtonText={t(SIGN_IN)} look='wide' />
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
    </div>
  );
}

export default Welcome;
