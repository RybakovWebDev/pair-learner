import type { EmailOtpType, User } from "@supabase/supabase-js";

import { supabase } from "@/utils/supabase/client";

// 254 characters is the longest a valid email address can be.
const MAX_EMAIL_LENGTH = 254;

function validateInput(email: string, password?: string): string | null {
  if (email.length < 5 || email.length > MAX_EMAIL_LENGTH) {
    return `Email must be between 5 and ${MAX_EMAIL_LENGTH} characters long.`;
  }
  if (password && (password.length < 6 || password.length > 65)) {
    return "Password must be between 6 and 65 characters long.";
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
