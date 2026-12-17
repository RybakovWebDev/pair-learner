import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, m } from "framer-motion";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/utils/supabase/client";
import { Eye, EyeOff, LogIn, Mail, UserPlus } from "react-feather";

import styles from "./Auth.module.css";

import ActionButton from "../ActionButton";
import AppleSignInButton from "../AppleSignInButton";
import GoogleSignInButton from "../GoogleSignInButton";
import { Section, SectionCard, SectionNote, SectionRow } from "../Section";
import SegmentSwitch from "../SegmentSwitch";

import { login, register, resetPassword, sendMagicLink } from "@/app/actions/auth";
import { useUserContext } from "@/contexts/UserContext";
import { useHydrated } from "@/hooks/useHydrated";

const loadFeatures = () => import("../../features").then((res) => res.default);

type AuthOption = "login" | "register" | "link";

const OPTIONS: { value: AuthOption; title: string }[] = [
  { value: "login", title: "Sign in" },
  { value: "register", title: "Register" },
  { value: "link", title: "Email link" },
];

const SUBMIT = {
  login: { text: "Sign in", icon: <LogIn size={20} /> },
  register: { text: "Register", icon: <UserPlus size={20} /> },
  link: { text: "Send email link", icon: <Mail size={20} /> },
};

const EASE_OUT = [0.32, 0.72, 0, 1] as const;

interface AuthProps {
  openButtonText: string;
  /** "small" for the header, "wide" for a card, "plain" without a look of its own: the place it's in gives it one. */
  look?: "small" | "wide" | "plain";
}

/** A button that opens the sign-in panel: a sheet from the bottom on a phone, a window on a wider screen. */
function Auth({ openButtonText, look = "small" }: AuthProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isWindow, setIsWindow] = useState(false);
  const [isStill, setIsStill] = useState(false); // for people who ask for less motion it only fades
  const [authOption, setAuthOption] = useState<AuthOption>("login");
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isButtonDisabled, setIsButtonDisabled] = useState(false);
  const [hideForgot, setHideForgot] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const { setUser } = useUserContext();
  const id = useId();
  const canPortal = useHydrated(); // the server has no document
  const panelRef = useRef<HTMLDivElement>(null);

  const open = () => {
    setIsWindow(window.matchMedia("(min-width: 680px)").matches);
    setIsStill(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    setIsOpen(true);
  };
  const close = () => setIsOpen(false);

  useEffect(() => {
    if (!isOpen) return;
    // The focus goes into the panel (not into a field: that would open a phone's keyboard), and back when it closes.
    const before = document.activeElement as HTMLElement | null;
    // Without scrolling: the sheet is still below the screen, and Safari would scroll it into view while it slides up.
    panelRef.current?.focus({ preventScroll: true });
    const closeOnEscape = (e: KeyboardEvent) => e.key === "Escape" && setIsOpen(false);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      before?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  const handleAuthOptionChange = (option: AuthOption) => {
    setAuthOption(option);
    setError(null);
    setSuccessMessage(null);
    setIsButtonDisabled(false);
  };

  const handleShowPassword = () => setShowPassword(!showPassword);

  const handleModalClick = (e: React.MouseEvent) => e.stopPropagation();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    const trimmedEmail = email.trim();
    const trimmedPassword = password.trim();

    try {
      let result;

      switch (authOption) {
        case "login":
          result = await login(trimmedEmail, trimmedPassword);
          break;
        case "register":
          result = await register(trimmedEmail, trimmedPassword);
          break;
        case "link":
          result = await sendMagicLink(trimmedEmail);
          break;
        default:
          throw new Error("Invalid auth option");
      }

      if (result.error) {
        throw new Error(result.error);
      }

      if (authOption === "register") {
        setSuccessMessage("Registration successful!\nPlease check your email to confirm your account.");
        setIsButtonDisabled(true);
      } else if (authOption === "link") {
        setSuccessMessage("Email link sent!\nPlease check your email to sign in.");
        setIsButtonDisabled(true);
      } else {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        setUser(user);
        setIsOpen(false);
        router.push("/learn");
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  // For the Apple and Google buttons.
  const handleProviderStart = () => {
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);
  };

  const handleProviderError = (message: string) => {
    setIsLoading(false);
    setError(message);
  };

  const handleForgotPassword = async () => {
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError("Please enter your email address first.");
      setIsLoading(false);
      return;
    }

    try {
      const result = await resetPassword(trimmedEmail);

      if (result.error) {
        throw new Error(result.error);
      }

      setSuccessMessage("Password reset email sent!\nPlease check your email to reset your password.");
      setIsButtonDisabled(true);
      setHideForgot(true);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const isOff = isLoading || isButtonDisabled;

  return (
    <LazyMotion features={loadFeatures}>
      <button type='button' className={look === "plain" ? undefined : styles.openButton} data-look={look} onClick={open}>
        {look !== "small" && <UserPlus size={look === "plain" ? 24 : 20} />}
        {openButtonText}
      </button>
      {/* At the end of the page, not beside the button: wherever the button is, its surroundings can't change the panel. */}
      {canPortal &&
        createPortal(
          <AnimatePresence>
            {isOpen && (
              <m.div
                className={styles.backdrop}
                onClick={close}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: isWindow ? 0.2 : 0.3 } }}
                exit={{ opacity: 0, transition: { duration: isWindow ? 0.15 : 0.22 } }}
              >
                <m.div
                  className={styles.panel}
                  ref={panelRef}
                  tabIndex={-1}
                  role='dialog'
                  aria-modal='true'
                  aria-label='Sign in or register'
                  // A sheet slides up from the edge of a phone; a window grows a little where it is.
                  // As one `transform`, which the graphics chip moves by itself: Google's code loads at the same moment, and
                  // framer would move `y` and `scale` by script, which then stutters. (Not to "none": it takes that for zero.)
                  initial={{ transform: isStill ? "none" : isWindow ? "scale(0.96)" : "translateY(100%)" }}
                  animate={{
                    transform: isStill ? "none" : isWindow ? "scale(1)" : "translateY(0%)",
                    transition: { duration: isWindow ? 0.2 : 0.3, ease: EASE_OUT },
                  }}
                  exit={{
                    transform: isStill ? "none" : isWindow ? "scale(0.98)" : "translateY(100%)",
                    transition: { duration: isWindow ? 0.15 : 0.22, ease: EASE_OUT },
                  }}
                  onClick={handleModalClick}
                >
                  <SegmentSwitch
                    kind='tabs'
                    look='band'
                    label='Way to sign in'
                    options={OPTIONS}
                    value={authOption}
                    onChange={handleAuthOptionChange}
                    disabled={isLoading} // one way of signing in at a time
                  />
                  <div className={styles.content}>
                    <SectionCard>
                      <SectionRow>
                        <form onSubmit={handleSubmit} className={styles.form}>
                          <label htmlFor={`${id}-email`}>Email</label>
                          <input
                            id={`${id}-email`}
                            className={styles.input}
                            type='email'
                            autoComplete='email'
                            autoCapitalize='none'
                            placeholder='Your email'
                            minLength={5}
                            maxLength={254}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                          />

                          {authOption !== "link" && (
                            <>
                              <label htmlFor={`${id}-password`}>Password</label>
                              <div className={styles.password}>
                                <input
                                  id={`${id}-password`}
                                  className={styles.input}
                                  type={showPassword ? "text" : "password"}
                                  autoComplete={authOption === "login" ? "current-password" : "new-password"}
                                  placeholder={authOption === "login" ? "Your password" : "New password"}
                                  minLength={6}
                                  maxLength={65}
                                  value={password}
                                  onChange={(e) => setPassword(e.target.value)}
                                  required
                                />
                                <button
                                  type='button'
                                  aria-label={showPassword ? "Hide password" : "Show password"}
                                  onClick={handleShowPassword}
                                >
                                  {showPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                                </button>
                              </div>
                            </>
                          )}

                          {authOption === "link" && (
                            <SectionNote>Sign in using a link sent to your email, no password needed.</SectionNote>
                          )}

                          <ActionButton type='submit' icon={SUBMIT[authOption].icon} busy={isLoading} disabled={isOff}>
                            {SUBMIT[authOption].text}
                          </ActionButton>
                        </form>

                        <div aria-live='polite' className={styles.message}>
                          {error && <p className={styles.error}>{error}</p>}
                          {successMessage?.split("\n").map((line) => (
                            <p key={line}>{line}</p>
                          ))}
                        </div>

                        {authOption === "login" && !hideForgot && (
                          <button type='button' className={styles.forgot} onClick={handleForgotPassword} disabled={isOff}>
                            Forgot password?
                          </button>
                        )}
                      </SectionRow>
                    </SectionCard>

                    {authOption === "login" && (
                      <Section title='Or continue with'>
                        <SectionCard>
                          <SectionRow>
                            <div className={styles.providers} inert={isLoading} data-off={isLoading || undefined}>
                              <AppleSignInButton
                                onStart={handleProviderStart}
                                onError={handleProviderError}
                                onSuccess={close}
                              />
                              <GoogleSignInButton
                                onStart={handleProviderStart}
                                onError={handleProviderError}
                                onSuccess={close}
                              />
                            </div>
                          </SectionRow>
                        </SectionCard>
                      </Section>
                    )}
                  </div>
                  <div className={styles.footer}>
                    <Link href='/privacy' onClick={close}>
                      Privacy policy
                    </Link>
                    <button type='button' className={styles.openButton} onClick={close}>
                      Cancel
                    </button>
                  </div>
                </m.div>
              </m.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </LazyMotion>
  );
}

export default Auth;
