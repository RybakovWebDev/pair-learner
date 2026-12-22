"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Check, Eye, EyeOff, Key, Mail, X } from "react-feather";

import styles from "./AccountSettings.module.css";

import ActionButton from "../ActionButton";
import { SectionNote, SectionRow } from "../Section";

import { changeEmail, changePassword } from "@/data/account";
import { useI18n } from "@/i18n/I18n";

type Field = "email" | "password";
type Message = { field: Field; text: string; isError?: boolean };

interface AccountDetailsFormProps {
  user: User;
  setUser: (user: User | null) => void;
}

/** The email and password rows on the account page. One is changed at a time, each with its own Save and Cancel. */
function AccountDetailsForm({ user, setUser }: AccountDetailsFormProps) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // The link in a password reset email leads here.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("reset") === "true") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows the address
      setEditing("password");
      setMessage({ field: "password", text: t("Please set your new password") });
    }
  }, [t]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing, user.id]); // until the account is known, nothing can have the focus

  const startEditing = (field: Field) => {
    if (isSubmitting || editing === field) return;
    setEditing(field);
    setDraft(field === "email" ? (user.email ?? "") : "");
    setShowPassword(false);
    setMessage(null);
  };

  const cancel = () => {
    setEditing(null);
    setDraft("");
    setMessage(null);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing || isSubmitting) return;
    const field = editing;
    const value = draft.trim();
    setMessage(null);

    if (!value || (field === "email" && value === user.email)) {
      setMessage({ field, text: t("No changes made.") });
      setEditing(null);
      return;
    }

    setIsSubmitting(true);
    try {
      const { data, error } = await (field === "email" ? changeEmail(value) : changePassword(value));
      if (error) throw error;
      if (data.user) setUser(data.user);
      setMessage({
        field,
        text:
          field === "email"
            ? t("Please check {email} for a confirmation link.", { email: value })
            : t("Your password has been changed."),
      });
      setEditing(null);
      setDraft("");
    } catch (error) {
      setMessage({ field, text: (error as Error).message, isError: true });
    } finally {
      setIsSubmitting(false);
    }
  };

  const saveAndCancel = (
    <div className={styles.saveAndCancel}>
      <ActionButton type='submit' icon={<Check size={20} />} busy={isSubmitting}>
        {isSubmitting ? t("Saving...") : t("Save")}
      </ActionButton>
      <ActionButton icon={<X size={20} />} onClick={cancel} disabled={isSubmitting}>
        {t("Cancel")}
      </ActionButton>
    </div>
  );

  const messageFor = (field: Field) => (
    <div aria-live='polite' aria-atomic='true' className={styles.message}>
      {message?.field === field && (
        <p className={message.isError ? styles.errorMessage : undefined}>{message.text}</p>
      )}
    </div>
  );

  return (
    <>
      <SectionRow>
        <form className={styles.form} onSubmit={save}>
          <label htmlFor='account-email'>{t("Email")}</label>
          <input
            id='account-email'
            ref={editing === "email" ? inputRef : undefined}
            className={styles.input}
            type='email'
            autoComplete='email'
            placeholder={user.id && t("Your email")}
            minLength={5}
            maxLength={254}
            required
            readOnly={editing !== "email" || isSubmitting}
            data-locked={editing !== "email" || undefined}
            value={editing === "email" ? draft : (user.email ?? "")}
            onChange={(e) => setDraft(e.target.value)}
            onClick={() => startEditing("email")}
          />
          {editing === "email" ? (
            saveAndCancel
          ) : (
            <ActionButton icon={<Mail size={20} />} onClick={() => startEditing("email")} disabled={isSubmitting}>
              {t("Change email")}
            </ActionButton>
          )}
        </form>
        {messageFor("email")}
        <SectionNote>
          {t("A confirmation link is sent to the new address. Your email changes once you open it.")}
        </SectionNote>
      </SectionRow>

      <SectionRow>
        <form className={styles.form} onSubmit={save}>
          {editing === "password" ? (
            <>
              <label htmlFor='account-password'>{t("New password")}</label>
              <div className={styles.passwordWrapper}>
                <input
                  id='account-password'
                  ref={inputRef}
                  className={styles.input}
                  type={showPassword ? "text" : "password"}
                  autoComplete='new-password'
                  placeholder={t("New password")}
                  minLength={6}
                  maxLength={65}
                  readOnly={isSubmitting}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <button
                  type='button'
                  className={styles.passwordVisibility}
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? t("Hide password") : t("Show password")}
                >
                  {showPassword ? (
                    <Eye size={20} color='var(--color-placeholder)' />
                  ) : (
                    <EyeOff size={20} color='var(--color-placeholder)' />
                  )}
                </button>
              </div>
              {saveAndCancel}
            </>
          ) : (
            <>
              <p className={styles.rowTitle}>{t("Password")}</p>
              <ActionButton icon={<Key size={20} />} onClick={() => startEditing("password")} disabled={isSubmitting}>
                {t("Change password")}
              </ActionButton>
            </>
          )}
        </form>
        {messageFor("password")}
        <SectionNote>
          {t("At least 6 characters. You can set a password even if you sign in with Apple, Google or an email link. Both ways will then work.")}
        </SectionNote>
      </SectionRow>
    </>
  );
}

export default AccountDetailsForm;
