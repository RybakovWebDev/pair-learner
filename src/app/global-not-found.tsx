import Link from "next/link";

import SiteLayout, { siteMetadata } from "@/site/SiteLayout";

import styles from "@/site/pages/notFound.module.css";

// An address that isn't a page. The two trees of pages (English, and the other languages) have a layout each, so Next.js
// needs this one besides them; it draws the same page around it, in English.
export const metadata = { ...siteMetadata("en"), title: "Not found · Pair Learner", robots: { index: false } };

export default function GlobalNotFound() {
  return (
    <SiteLayout lang='en'>
      <main className={styles.main}>
        <h1>Page not found</h1>
        <p>This page doesn’t exist.</p>
        <Link prefetch={false} href='/'>Go to the home page</Link>
      </main>
    </SiteLayout>
  );
}
