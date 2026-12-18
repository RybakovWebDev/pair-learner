import type { Lang } from "@/i18n/languages";
import { pageMetadata } from "@/site/SiteLayout";
import { getI18n } from "@/i18n/server";
import dynamic from "next/dynamic";

import styles from "./home.module.css";

import Welcome from "@/components/Welcome";

import { msg } from "@/i18n/translate";
import { SITE_URL } from "@/constants";

const Footer = dynamic(() => import("@/components/Footer"));

export const homeMetadata = (lang: Lang) =>
  pageMetadata(lang, "/", { title: msg("Pair Learner: word matching game with your own vocabulary") });

/** What this is, for search engines. */
const ABOUT = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Pair Learner",
  url: SITE_URL,
  description: msg("A word matching game for learning vocabulary with your own word pairs."),
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: { "@type": "Person", name: "Andrey Rybakov" },
};

export default function Home({ lang }: { lang: Lang }) {
  const { t, href } = getI18n(lang);
  const about = { ...ABOUT, url: `${SITE_URL}${href("/")}`, description: t(ABOUT.description), inLanguage: lang };
  return (
    <main className={styles.main}>
      <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(about) }} />
      <Welcome />
      <Footer />
    </main>
  );
}
