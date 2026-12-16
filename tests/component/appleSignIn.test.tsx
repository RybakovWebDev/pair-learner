// @vitest-environment jsdom
//
// Signing in with Apple. Apple's own window and the server action are stand-ins; nothing here reaches Apple or Supabase.
import { createHash } from "node:crypto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { signInWithApple, router, setUser } = vi.hoisted(() => ({
  signInWithApple: vi.fn(),
  router: { push: vi.fn() },
  setUser: vi.fn(),
}));
vi.mock("@/app/actions/auth", () => ({ signInWithApple }));
vi.mock("@/contexts/UserContext", () => ({ useUserContext: () => ({ setUser }) }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next/script", () => ({ default: () => null }));

import AppleSignInButton from "@/components/AppleSignInButton";

const apple = { init: vi.fn(), signIn: vi.fn() };
const on = { onStart: vi.fn(), onError: vi.fn(), onSuccess: vi.fn() };
const USER = { id: "u" };

async function click() {
  render(<AppleSignInButton {...on} />);
  await new Promise((resolve) => setTimeout(resolve, 50)); // the nonce is made right after it appears
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Apple" }));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("NEXT_PUBLIC_APPLE_CLIENT_ID", "app.example.web");
  window.AppleID = { auth: apple };
  apple.signIn.mockResolvedValue({ authorization: { id_token: "token" } });
  signInWithApple.mockResolvedValue({ user: USER });
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  delete window.AppleID;
});

it("signs in and goes to Learn; Apple gets only the fingerprint of the nonce Supabase gets", async () => {
  await click();
  await waitFor(() => expect(router.push).toHaveBeenCalledWith("/learn"));
  const [token, nonce] = signInWithApple.mock.calls[0];
  expect(token).toBe("token");
  expect(apple.init.mock.calls[0][0]).toMatchObject({
    clientId: "app.example.web",
    usePopup: true,
    nonce: createHash("sha256").update(nonce).digest("hex"),
  });
  expect(setUser).toHaveBeenCalledWith(USER);
  expect(on.onSuccess).toHaveBeenCalledTimes(1);
  expect(on.onError).not.toHaveBeenCalled();
});

it("says nothing when Apple's window is closed, and can be tried again with a new nonce", async () => {
  apple.signIn.mockRejectedValueOnce({ error: "popup_closed_by_user" });
  await click();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(on.onStart).not.toHaveBeenCalled(); // so the rest of the panel was never locked
  expect(on.onError).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Sign in with Apple" }));
  await waitFor(() => expect(on.onSuccess).toHaveBeenCalled());
  expect(apple.init.mock.calls[1][0].nonce).not.toBe(apple.init.mock.calls[0][0].nonce);
});

it("shows why it failed", async () => {
  signInWithApple.mockResolvedValue({ error: "Unacceptable audience", user: null });
  await click();
  await waitFor(() => expect(on.onError).toHaveBeenCalledWith("Unacceptable audience"));
  expect(router.push).not.toHaveBeenCalled();
});

it("says so when Apple's script hasn't loaded", async () => {
  delete window.AppleID;
  await click();
  expect(on.onError).toHaveBeenCalledWith("Apple sign-in couldn't be loaded. Please try again in a moment.");
});

it("isn't shown while the site has no Apple id", () => {
  vi.stubEnv("NEXT_PUBLIC_APPLE_CLIENT_ID", "");
  render(<AppleSignInButton {...on} />);
  expect(screen.queryByRole("button")).toBeNull();
});
