"use client";
import { useEffect, useState } from "react";
import { LazyMotion } from "framer-motion";
import { useRouter } from "@/i18n/navigation";
import type { User } from "@supabase/supabase-js";

import styles from "./AccountSettings.module.css";

import Auth from "../Auth";
import { ModeTable } from "../ModeComparison";
import { Section, SectionCard, SectionRow } from "../Section";
import AccountDetailsForm from "./AccountDetailsForm";
import DeleteAccount from "./DeleteAccount";
import DeleteAllData from "./DeleteAllData";
import LibraryBackup from "./LibraryBackup";
import SignOut from "./SignOut";

import { useLibrary } from "@/contexts/LibraryContext";
import { useUserContext } from "@/contexts/UserContext";
import type { Library } from "@/data/library";
import { onlyIf } from "@/utils/onlyIf";
import { useI18n } from "@/i18n/I18n";

/** Stands in until the account is known, so the page is there already. Nothing on it can be used until then. */
const NOBODY = { id: "", email: "" } as User;
const NO_LIBRARY = { userId: "" } as Library;

const loadFeatures = () => import("../../features").then((res) => res.default);

function AccountSettings() {
  const { t } = useI18n();
  const { user, setUser } = useUserContext();
  const { library, mode, loading } = useLibrary();
  const router = useRouter();
  // After an import or "Delete all", the counts that decide which buttons work are read again.
  const [version, setVersion] = useState(0);
  // After a "Delete all", Export library looks again whether there's anything left to export.
  const [deletions, setDeletions] = useState(0);

  useEffect(() => {
    if (!loading && !mode) {
      router.replace("/");
    }
  }, [mode, loading, router]);

  // For someone on their way to the home page.
  if (!mode && !loading) return <div className={styles.loadingScreen} />;
  if (mode === "local" && library) return <LocalAccount library={library} />;
  const account = user ?? NOBODY;

  return (
    <LazyMotion features={loadFeatures}>
      {/* data-account: not drawn for "Local only" before React runs, which then shows LocalAccount. */}
      <div className={styles.wrapper} inert={!user || !library} data-if={onlyIf("signed-in", !user)} data-account>
        <h1>{t("Account")}</h1>

        {/* A header above the first card like every other, as in the app: "Local only" without an account. */}
        <Section title={t("Signed in")}>
          <div data-tour='accountMode'>
            <SectionCard>
              <AccountDetailsForm user={account} setUser={setUser} />
              <SignOut />
            </SectionCard>
          </div>
        </Section>

        <Section title={t("Backup")}>
          <SectionCard>
            <LibraryBackup library={library ?? NO_LIBRARY} deletions={deletions} onChanged={() => setVersion((v) => v + 1)} />
          </SectionCard>
        </Section>

        <Section title={t("Delete data")}>
          <SectionCard>
            <DeleteAllData key={version} library={library ?? NO_LIBRARY} onDeleted={() => setDeletions((n) => n + 1)} />
            <DeleteAccount user={account} />
          </SectionCard>
        </Section>
      </div>
    </LazyMotion>
  );
}

/** Account without an account ("Local only"), as in the app: where the words are, the two ways compared and signing in,
 * then the backup, which matters most here, and deleting. */
function LocalAccount({ library }: { library: Library }) {
  const { t } = useI18n();
  const [version, setVersion] = useState(0);
  // After a "Delete all", Export library looks again whether there's anything left to export.
  const [deletions, setDeletions] = useState(0);
  return (
    <LazyMotion features={loadFeatures}>
      <div className={styles.wrapper}>
        <h1>{t("Account")}</h1>

        <Section title={t("Local only")}>
          <div data-tour='accountMode'>
          <SectionCard>
            <SectionRow>
              <p>{t("Your words are saved in this browser only. Export a backup to keep a copy, or sign in to sync them.")}</p>
              <Auth openButtonText={t("Sign in or register")} look='wide' />
            </SectionRow>
            <SectionRow>
              <ModeTable />
            </SectionRow>
          </SectionCard>
          </div>
        </Section>

        <Section title={t("Backup")}>
          <SectionCard>
            <LibraryBackup library={library} deletions={deletions} onChanged={() => setVersion((v) => v + 1)} />
          </SectionCard>
        </Section>

        <Section title={t("Delete data")}>
          <SectionCard>
            <DeleteAllData key={version} library={library} onDeleted={() => setDeletions((n) => n + 1)} />
          </SectionCard>
        </Section>
      </div>
    </LazyMotion>
  );
}

export default AccountSettings;
