"use client";
import { useEffect } from "react";
import { LazyMotion } from "framer-motion";
import { useRouter } from "next/navigation";

import styles from "./AccountSettings.module.css";

import Spinner from "../Spinner";
import AccountDetailsForm from "./AccountDetailsForm";
import { DeleteAllModal, DeleteAllSection, useDeleteAllData } from "./DeleteAllData";

import { useUserContext } from "@/contexts/UserContext";

const loadFeatures = () => import("../../features").then((res) => res.default);

function AccountSettings() {
  const { user, loading, setUser } = useUserContext();
  const router = useRouter();
  const deleteAll = useDeleteAllData(user);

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
      <section className={styles.mainWrapper}>
        <h1>Update account information</h1>
        <p>
          Here you can change your email address and password. If you are using Magic Link or Google to login, you can
          also add a password to enable email/password login.
        </p>

        <AccountDetailsForm user={user} setUser={setUser} />

        <DeleteAllSection {...deleteAll} />
      </section>

      <DeleteAllModal {...deleteAll} />
    </LazyMotion>
  );
}

export default AccountSettings;
