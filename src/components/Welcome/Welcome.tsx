"use client";
import Link from "next/link";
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

const SIGN_IN = "Sign in or register to start";

/** The home page: what this is and the way in, with the game to try beside it, then what else there is. Everything starts
 * at the left of its card. */
function Welcome() {
  const { user, loading } = useUserContext();

  return (
    <div className={styles.page}>
      {!user && <AccountDeletedNotice />}

      <div className={styles.top}>
        <div className={styles.intro}>
          <h1>
            <span className={styles.firstLine}>
              Memorize <span className={styles.underlined}>anything</span>,
            </span>
            <br />
            your way.
          </h1>
          <p>Make your own word pairs in any language, or of any facts, and learn them with a quick matching game.</p>
          {/* Only on a wide screen: on a phone the demo comes first, and the card further down has the button. */}
          {(user || loading) && (
            <div className={styles.wayIn} data-if={onlyIf("signed-in", !user)}>
              <Link href='/learn'>
                <Play size={24} />
                Start learning
              </Link>
            </div>
          )}
          {!user && (
            <div className={styles.wayIn} data-if={onlyIf("signed-out", loading)}>
              <Auth openButtonText={SIGN_IN} look='plain' />
            </div>
          )}
        </div>
        <Demo />
      </div>

      <Features />

      {!user && (
        <section className={styles.start} aria-labelledby='start-title' data-if={onlyIf("signed-out", loading)}>
          <div>
            <h2 id='start-title'>Practice with your own words</h2>
            <p>With a free account, your words are saved to the cloud, for this website and your other devices.</p>
          </div>
          <Auth openButtonText={SIGN_IN} look='wide' />
        </section>
      )}

      <section className={styles.free} aria-labelledby='free-title'>
        <BeatingHeart>
          <div>
            <h2 id='free-title'>Free, with no ads</h2>
            <p>Every feature is included. Donations are optional.</p>
          </div>
        </BeatingHeart>
        <div>
          <p>If you enjoy Pair Learner, you can support me with a donation.</p>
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
