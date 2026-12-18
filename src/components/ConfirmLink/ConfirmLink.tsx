"use client";
import { useEffect, useRef } from "react";

import styles from "./ConfirmLink.module.css";

import Spinner from "../Spinner";

import { confirmEmailLink } from "@/data/auth";
import { useI18n } from "@/i18n/I18n";

/** Where the links in our emails lead (a new account, an email link, a new password): signs in with the link's one-time
 * code and goes on. The address is replaced, so the code doesn't stay in the browser's history. */
function ConfirmLink() {
  const { t } = useI18n();
  const hasStarted = useRef(false); // the code works only once

  useEffect(() => {
    if (hasStarted.current) return;
    hasStarted.current = true;
    confirmEmailLink(window.location.search).then((next) => window.location.replace(next));
  }, []);

  return (
    <div className={styles.wrapper} role='status' aria-label={t("Signing in")}>
      <Spinner margin='0' height='48px' width='48px' borderWidth='3px' />
    </div>
  );
}

export default ConfirmLink;
