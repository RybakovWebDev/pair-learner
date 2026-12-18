import type { EmailOtpType, User } from "@supabase/supabase-js";

import { tr } from "@/i18n/I18n";
import { supabase } from "@/utils/supabase/client";

// 254 characters is the longest a valid email address can be.
const MAX_EMAIL_LENGTH = 254;

function validateInput(email: string, password?: string): string | null {
  if (email.length < 5 || email.length > MAX_EMAIL_LENGTH) {
    return tr("Email must be between 5 and {max} characters long.", { max: MAX_EMAIL_LENGTH });
  }
  if (password && (password.length < 6 || password.length > 65)) {
    return tr("Password must be between 6 and 65 characters long.");
  }
  return null;
}

export async function login(email: string, password: string) {
  const validationError = validateInput(email, password);
  if (validationError) {
    return { error: validationError };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: error.message };
  }

  return { user: data.user };
}

export async function signInWithGoogle(credential: string): Promise<{ error?: string; user: User | null }> {
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: credential,
  });

  if (error) {
    return { error: error.message, user: null };
  }

  return { user: data.user };
}

/** `nonce` is the original of the fingerprint Apple put in the token. Supabase compares them, so a token works only once. */
export async function signInWithApple(token: string, nonce: string): Promise<{ error?: string; user: User | null }> {
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "apple",
    token,
    nonce,
  });

  if (error) {
    return { error: error.message, user: null };
  }

  return { user: data.user };
}

export async function register(email: string, password: string) {
  const validationError = validateInput(email, password);
  if (validationError) {
    return { error: validationError };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm`,
    },
  });

  if (error) {
    return { error: error.message };
  }

  return { user: data.user };
}

export async function sendMagicLink(email: string) {
  const validationError = validateInput(email);
  if (validationError) {
    return { error: validationError };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm`,
    },
  });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

export async function resetPassword(email: string) {
  const validationError = validateInput(email);
  if (validationError) {
    return { error: validationError };
  }

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/confirm`,
  });

  if (error) {
    return { error: error.message };
  }

  return { success: true };
}

/** Uses the one-time code in the address of a link from an email. Returns where to go next. */
export async function confirmEmailLink(search: string): Promise<string> {
  const params = new URLSearchParams(search);
  const token_hash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  if (!token_hash || !type) return "/?error=auth_error";

  const { error } = await supabase.auth.verifyOtp({ type, token_hash });
  if (error) return "/?error=auth_error";
  return type === "recovery" ? "/account?reset=true" : "/";
}

/** Signs in with the code from a sign-in or registration email, as the app does. The email's link, pasted into the same
 * field, works too: an iPhone with the app opens the link in the app, so it can be copied here instead. */
export async function signInWithCode(email: string, input: string) {
  const text = input.trim();
  const link = /[?&]token_hash=([^&\s]+)/.exec(text);
  const type = /[?&]type=([a-z_]+)/.exec(text)?.[1] as EmailOtpType | undefined;
  const { error } = link
    ? await supabase.auth.verifyOtp({ token_hash: decodeURIComponent(link[1]), type: type ?? "email" })
    : await supabase.auth.verifyOtp({ email, token: text.replace(/\s/g, ""), type: "email" });
  return error ? { error: error.message } : {};
}
