"use client";
import { useEffect } from "react";
import { LazyMotion } from "framer-motion";
import { useRouter } from "next/navigation";

import styles from "./AccountSettings.module.css";

import { Section, SectionCard } from "../Section";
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

  // The server knows who is signed in, so this is only for someone who isn't, on their way to the home page.
  if (!user) return <div className={styles.loadingScreen} />;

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
