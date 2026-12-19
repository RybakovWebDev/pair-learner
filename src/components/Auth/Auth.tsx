import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, LazyMotion, m } from "framer-motion";
import { createPortal } from "react-dom";
import { Link } from "@/i18n/navigation";
import { useRouter } from "@/i18n/navigation";
import { supabase } from "@/utils/supabase/client";
import { ArrowRightCircle, Eye, EyeOff, LogIn, Mail, UserPlus } from "react-feather";

import styles from "./Auth.module.css";

import ActionButton from "../ActionButton";
import AppleSignInButton from "../AppleSignInButton";
import GoogleSignInButton from "../GoogleSignInButton";
import { Section, SectionCard, SectionNote, SectionRow } from "../Section";
import SegmentSwitch from "../SegmentSwitch";

import { login, register, resetPassword, sendMagicLink, signInWithCode } from "@/data/auth";
import { useUserContext } from "@/contexts/UserContext";
import { useHydrated } from "@/hooks/useHydrated";
import { useI18n } from "@/i18n/I18n";
import { msg } from "@/i18n/translate";

const loadFeatures = () => import("../../features").then((res) => res.default);

type AuthOption = "login" | "register" | "link";

const OPTIONS: { value: AuthOption; title: string }[] = [
  { value: "login", title: msg("Sign in") },
  { value: "register", title: msg("Register") },
  { value: "link", title: msg("Email link") },
];

const SUBMIT = {
  login: { text: msg("Sign in"), icon: <LogIn size={20} /> },
  register: { text: msg("Register"), icon: <UserPlus size={20} /> },
  link: { text: msg("Send email link"), icon: <Mail size={20} /> },
};

const EASE_OUT = [0.32, 0.72, 0, 1] as const;
/** The sheet on a phone: long enough for its start to be seen (the curve is quick there), shorter on the way out. */
const SHEET_IN = 0.5;
const SHEET_OUT = 0.32;

interface AuthProps {
  openButtonText: string;
  /** "small" for the header, "wide" for a card, "plain" without a look of its own: the place it's in gives it one. */
  look?: "small" | "wide" | "plain";
}

/** A button that opens the sign-in panel: a sheet from the bottom on a phone, a window on a wider screen. */
function Auth({ openButtonText, look = "small" }: AuthProps) {
  const { t } = useI18n();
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
  /** Where a sign-in or registration email went: then the panel asks for its code. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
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
    startOver();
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

      if (authOption === "register" || authOption === "link") {
        setSentTo(trimmedEmail);
        setCode("");
      } else {
        await finishSignIn();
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

  const finishSignIn = async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    setUser(user);
    setIsOpen(false);
    router.push("/learn");
  };

  const handleCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!sentTo || !code.trim() || isLoading) return;
    setError(null);
    setIsLoading(true);
    const result = await signInWithCode(sentTo, code);
    if (result.error) {
      setError(result.error);
      setIsLoading(false);
      return;
    }
    await finishSignIn();
    setIsLoading(false);
  };

  const startOver = () => {
    setSentTo(null);
    setCode("");
    setError(null);
  };

  const handleForgotPassword = async () => {
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setError(t("Please enter your email address first."));
      setIsLoading(false);
      return;
    }

    try {
      const result = await resetPassword(trimmedEmail);

      if (result.error) {
        throw new Error(result.error);
      }

      setSuccessMessage(t("Password reset email sent!\nPlease check your email to reset your password."));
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
      <button type='button' className={look === "plain" ? undefined : styles.openButton} data-look={look} data-opens-sign-in onClick={open}>
        {look !== "small" && <UserPlus size={look === "plain" ? 24 : 20} />}
        {openButtonText}
      </button>
      {/* At the end of the page, not beside the button: wherever the button is, its surroundings can't change the panel. */}
      {canPortal &&
        createPortal(
          <AnimatePresence>
            {isOpen && [
              // The sheet isn't inside the shade: on an iPhone a sheet that moves inside something fading (and blurred)
              // is drawn again with it on every frame, and stutters.
              <m.div
                key='shade'
                className={styles.backdrop}
                onClick={close}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1, transition: { duration: isWindow ? 0.2 : SHEET_IN } }}
                exit={{ opacity: 0, transition: { duration: isWindow ? 0.15 : SHEET_OUT } }}
              />,
                <m.div
                  key='panel'
                  className={styles.panel}
                  ref={panelRef}
                  tabIndex={-1}
                  role='dialog'
                  aria-modal='true'
                  aria-label={t("Sign in or register")}
                  // A sheet slides up from the edge of a phone; a window grows a little where it is.
                  // As one `transform`, which the graphics chip moves by itself: Google's code loads at the same moment, and
                  // framer would move `y` and `scale` by script, which then stutters. (Not to "none": it takes that for zero.)
                  initial={{ transform: isStill ? "none" : isWindow ? "scale(0.96)" : "translateY(100%)" }}
                  animate={{
                    transform: isStill ? "none" : isWindow ? "scale(1)" : "translateY(0%)",
                    transition: { duration: isWindow ? 0.2 : SHEET_IN, ease: EASE_OUT },
                  }}
                  exit={{
                    transform: isStill ? "none" : isWindow ? "scale(0.98)" : "translateY(100%)",
                    transition: { duration: isWindow ? 0.15 : SHEET_OUT, ease: EASE_OUT },
                  }}
                  onClick={handleModalClick}
                >
                  <SegmentSwitch
                    kind='tabs'
                    look='band'
                    label={t("Way to sign in")}
                    options={OPTIONS.map((option) => ({ ...option, title: t(option.title) }))}
                    value={authOption}
                    onChange={handleAuthOptionChange}
                    disabled={isLoading} // one way of signing in at a time
                  />
                  <div className={styles.content}>
                    <SectionCard>
                      <SectionRow>
                        {sentTo ? (
                          // The second step, as in the app: where the email went, and a field for its code.
                          <form onSubmit={handleCode} className={styles.form}>
                            <div className={styles.sent}>
                              <p className={styles.sentTitle}>{t("Check your email")}</p>
                              <p>{t("We sent a link to {email}. Open it, or enter the code from the email.", { email: sentTo })}</p>
                            </div>
                            <label htmlFor={`${id}-code`}>{t("Code")}</label>
                            <input
                              id={`${id}-code`}
                              className={styles.input}
                              inputMode='numeric'
                              autoComplete='one-time-code'
                              autoCapitalize='none'
                              spellCheck={false}
                              placeholder={t("Code")}
                              value={code}
                              onChange={(e) => setCode(e.target.value)}
                              disabled={isLoading}
                            />
                            <ActionButton type='submit' icon={<ArrowRightCircle size={20} />} busy={isLoading} disabled={!code.trim()}>
                              {t("Sign in")}
                            </ActionButton>
                            <div aria-live='polite' className={styles.message}>
                              {error && <p className={styles.error}>{error}</p>}
                            </div>
                            <SectionNote>{t("It can take a minute to arrive. Look in your spam folder too.")}</SectionNote>
                            <button type='button' className={styles.forgot} onClick={startOver} disabled={isLoading}>
                              {t("Use another email or send a new one")}
                            </button>
                          </form>
                        ) : (
                          <>
                          <form onSubmit={handleSubmit} className={styles.form}>
                            <label htmlFor={`${id}-email`}>{t("Email")}</label>
                            <input
                              id={`${id}-email`}
                              className={styles.input}
                              type='email'
                              autoComplete='email'
                              autoCapitalize='none'
                              placeholder={t("Your email")}
                              minLength={5}
                              maxLength={254}
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              required
                            />

                            {authOption !== "link" && (
                              <>
                                <label htmlFor={`${id}-password`}>{t("Password")}</label>
                                <div className={styles.password}>
                                  <input
                                    id={`${id}-password`}
                                    className={styles.input}
                                    type={showPassword ? "text" : "password"}
                                    autoComplete={authOption === "login" ? "current-password" : "new-password"}
                                    placeholder={authOption === "login" ? t("Your password") : t("New password")}
                                    minLength={6}
                                    maxLength={65}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                  />
                                  <button
                                    type='button'
                                    aria-label={showPassword ? t("Hide password") : t("Show password")}
                                    onClick={handleShowPassword}
                                  >
                                    {showPassword ? <Eye size={20} /> : <EyeOff size={20} />}
                                  </button>
                                </div>
                              </>
                            )}

                            {authOption === "link" && (
                              <SectionNote>{t("Sign in using a link sent to your email, no password needed.")}</SectionNote>
                            )}

                            <ActionButton type='submit' icon={SUBMIT[authOption].icon} busy={isLoading} disabled={isOff}>
                              {t(SUBMIT[authOption].text)}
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
                              {t("Forgot password?")}
                            </button>
                          )}
                          </>
                        )}
                      </SectionRow>
                    </SectionCard>

                    {authOption === "login" && (
                      <Section title={t("Or continue with")}>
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
                      {t("Privacy policy")}
                    </Link>
                    <button type='button' className={styles.openButton} onClick={close}>
                      {t("Cancel")}
                    </button>
                  </div>
                </m.div>,
            ]}
          </AnimatePresence>,
          document.body,
        )}
    </LazyMotion>
  );
}

export default Auth;
