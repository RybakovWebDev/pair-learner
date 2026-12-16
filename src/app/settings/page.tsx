import dynamic from "next/dynamic";

import styles from "../account/page.module.css";

import Settings from "@/components/Settings";

const Footer = dynamic(() => import("@/components/Footer"));

export const metadata = { title: "Settings · Pair Learner" };

export default function SettingsPage() {
  return (
    <main className={styles.main}>
      <Settings />
      <Footer />
    </main>
  );
}
