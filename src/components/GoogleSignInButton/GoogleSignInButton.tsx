"use client";
import { memo, useEffect, useCallback, useRef } from "react";
import Script from "next/script";
import { useRouter } from "@/i18n/navigation";

import styles from "./GoogleSignInButton.module.css";

import { useUserContext } from "@/contexts/UserContext";
import { signInWithGoogle } from "@/data/auth";
import { useI18n } from "@/i18n/I18n";

interface GoogleSignInProps {
  /** Google has answered and the sign-in is under way. */
  onStart: () => void;
  onError: (error: string) => void;
  onSuccess: () => void;
}

function GoogleSignInButton({ onStart, onError, onSuccess }: GoogleSignInProps) {
  const { lang } = useI18n();
  const router = useRouter();
  const { setUser } = useUserContext();
  const isInitialized = useRef(false);

  const handleCredentialResponse = useCallback(
    async (response: { credential: string }) => {
      onStart();
      try {
        const result = await signInWithGoogle(response.credential);

        if (result.error) {
          throw new Error(result.error);
        }

        setUser(result.user);
        onSuccess();
        router.push("/learn");
      } catch (error) {
        onError((error as Error).message);
      }
    },
    [router, setUser, onStart, onError, onSuccess]
  );

  const initializeButton = useCallback(() => {
    const buttonElement = document.getElementById("g_id_signin");
    if (!buttonElement || !window.google?.accounts || isInitialized.current) return;

    window.google.accounts.id.initialize({
      client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID!,
      callback: handleCredentialResponse,
    });

    window.google.accounts.id.renderButton(buttonElement, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "pill",
      logo_alignment: "left",
      width: 240,
      locale: lang, // Google writes its button in the page's language
    });

    isInitialized.current = true;
  }, [handleCredentialResponse, lang]);

  useEffect(() => {
    if (window.google?.accounts) {
      initializeButton();
    }
  }, [initializeButton]);

  return (
    <>
      {/* With the language, so the button Google shows while its own one loads isn't in the language of wherever the
          visitor is (it was Georgian for half a second on a German page). */}
      <Script src={`https://accounts.google.com/gsi/client?hl=${lang}`} strategy='afterInteractive' onLoad={initializeButton} />
      <div id='g_id_signin' className={styles.wrapper} />
    </>
  );
}

export default memo(GoogleSignInButton);
