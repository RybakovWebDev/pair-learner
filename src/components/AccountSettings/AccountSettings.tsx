"use client";
import { useEffect } from "react";
import { LazyMotion } from "framer-motion";
import { useRouter } from "@/i18n/navigation";
import type { User } from "@supabase/supabase-js";

import styles from "./AccountSettings.module.css";

import { Section, SectionCard } from "../Section";
import AccountDetailsForm from "./AccountDetailsForm";
import DeleteAccount from "./DeleteAccount";
import DeleteAllData from "./DeleteAllData";
import SignOut from "./SignOut";

import { useUserContext } from "@/contexts/UserContext";
import { onlyIf } from "@/utils/onlyIf";
import { useI18n } from "@/i18n/I18n";

/** Stands in until the account is known, so the page is there already. Nothing on it can be used until then. */
const NOBODY = { id: "", email: "" } as User;

const loadFeatures = () => import("../../features").then((res) => res.default);

function AccountSettings() {
  const { t } = useI18n();
  const { user, loading, setUser } = useUserContext();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [user, loading, router]);

  // For someone on their way to the home page.
  if (!user && !loading) return <div className={styles.loadingScreen} />;
  const account = user ?? NOBODY;

  return (
    <LazyMotion features={loadFeatures}>
      <div className={styles.wrapper} inert={!user} data-if={onlyIf("signed-in", !user)}>
        <h1>{t("Account")}</h1>

        <SectionCard>
          <AccountDetailsForm user={account} setUser={setUser} />
          <SignOut />
        </SectionCard>

        <Section title={t("Delete data")}>
          <SectionCard>
            <DeleteAllData user={account} />
            <DeleteAccount user={account} />
          </SectionCard>
        </Section>
      </div>
    </LazyMotion>
  );
}

export default AccountSettings;
