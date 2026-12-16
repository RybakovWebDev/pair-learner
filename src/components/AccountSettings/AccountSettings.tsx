"use client";
import { useEffect } from "react";
import { LazyMotion } from "framer-motion";
import { useRouter } from "next/navigation";

import styles from "./AccountSettings.module.css";

import { Section, SectionCard } from "../Section";
import Spinner from "../Spinner";
import AccountDetailsForm from "./AccountDetailsForm";
import DeleteAccount from "./DeleteAccount";
import DeleteAllData from "./DeleteAllData";
import SignOut from "./SignOut";

import { useUserContext } from "@/contexts/UserContext";

const loadFeatures = () => import("../../features").then((res) => res.default);

function AccountSettings() {
  const { user, loading, setUser } = useUserContext();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/");
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className={styles.loadingScreen}>
        <Spinner />
      </div>
    );
  }

  return (
    <LazyMotion features={loadFeatures}>
      <div className={styles.wrapper}>
        <h1>Account</h1>

        <SectionCard>
          <AccountDetailsForm user={user} setUser={setUser} />
          <SignOut />
        </SectionCard>

        <Section title='Delete data'>
          <SectionCard>
            <DeleteAllData user={user} />
            <DeleteAccount user={user} />
          </SectionCard>
        </Section>
      </div>
    </LazyMotion>
  );
}

export default AccountSettings;
