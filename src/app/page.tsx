import type { Metadata } from "next";
import dynamic from "next/dynamic";

import styles from "./page.module.css";

import Welcome from "@/components/Welcome";

import { SITE_URL } from "@/constants";

const Footer = dynamic(() => import("@/components/Footer"));

export const metadata: Metadata = {
  title: "Pair Learner: word matching game with your own vocabulary",
  alternates: { canonical: "/" },
};

/** What this is, for search engines. */
const ABOUT = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Pair Learner",
  url: SITE_URL,
  description: "A word matching game for learning vocabulary with your own word pairs.",
  applicationCategory: "EducationalApplication",
  operatingSystem: "Any",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  author: { "@type": "Person", name: "Andrey Rybakov" },
};

export default function Home() {
  return (
    <main className={styles.main}>
      <script type='application/ld+json' dangerouslySetInnerHTML={{ __html: JSON.stringify(ABOUT) }} />
      <Welcome />
      <Footer />
    </main>
  );
}
