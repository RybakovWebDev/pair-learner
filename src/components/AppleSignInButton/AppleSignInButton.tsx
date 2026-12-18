"use client";
import { useEffect, useRef } from "react";
import Script from "next/script";
import { useRouter } from "@/i18n/navigation";

import styles from "./AppleSignInButton.module.css";

import { signInWithApple } from "@/data/auth";
import { useUserContext } from "@/contexts/UserContext";
import "@/types/apple";
import { useI18n } from "@/i18n/I18n";

const SCRIPT = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";

// Closing Apple's window, or opening it a second time, isn't an error worth showing.
const CANCELLED = ["popup_closed_by_user", "user_cancelled_authorize", "user_trigger_new_signin_flow"];

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");

/** A long random text, used once, and its fingerprint (SHA-256). */
async function createNonce() {
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
  return { nonce, hashed: toHex(new Uint8Array(hash)) };
}

interface AppleSignInProps {
  /** Apple has answered and the sign-in is under way. */
  onStart: () => void;
  onError: (error: string) => void;
  onSuccess: () => void;
}

/** Apple's window returns a signed token, which Supabase checks, as with Google. Not shown until Apple's id is set. */
function AppleSignInButton({ onStart, onError, onSuccess }: AppleSignInProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { setUser } = useUserContext();
  const clientId = process.env.NEXT_PUBLIC_APPLE_CLIENT_ID;
  const prepared = useRef<{ nonce: string; hashed: string } | null>(null);

  // Made before the click: browsers only let a window open right after one, so nothing may be waited for then.
  const prepare = async () => {
    prepared.current = null;
    try {
      prepared.current = await createNonce();
    } catch (error) {
      console.error("Error preparing Sign in with Apple:", error);
    }
  };

  useEffect(() => {
    prepare();
  }, []);

  const handleClick = async () => {
    const current = prepared.current;
    if (!window.AppleID || !current) {
      onError(t("Apple sign-in couldn't be loaded. Please try again in a moment."));
      return;
    }

    try {
      window.AppleID.auth.init({
        clientId: clientId!,
        scope: "email",
        redirectURI: `${window.location.origin}/`, // has to be listed at Apple, though nobody is sent there
        nonce: current.hashed,
        usePopup: true,
      });
      const { authorization } = await window.AppleID.auth.signIn();

      onStart();
      const result = await signInWithApple(authorization.id_token, current.nonce);
      if (result.error) {
        throw new Error(result.error);
      }

      setUser(result.user);
      onSuccess();
      router.push("/learn");
    } catch (error) {
      prepare(); // a new one for the next try
      const code = (error as { error?: string })?.error;
      if (code && CANCELLED.includes(code)) return;
      onError(error instanceof Error ? error.message : t("Signing in with Apple didn't work. Please try again."));
    }
  };

  if (!clientId) return null;

  return (
    <>
      <Script src={SCRIPT} strategy='afterInteractive' />
      <button type='button' className={styles.button} onClick={handleClick}>
        <svg width='16' height='16' viewBox='0 0 24 24' fill='currentColor' aria-hidden='true'>
          <path d='M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701' />
        </svg>
        {t("Sign in with Apple")}
      </button>
    </>
  );
}

export default AppleSignInButton;
