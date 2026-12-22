// @vitest-environment jsdom
//
// Who is signed in, and asking the server again when the tab comes back to the front. Supabase is a stand-in here; the
// same in a browser, with the server's answers: tests/e2e/auth.spec.ts, "an account deleted on another device".
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { auth, rpc, listeners } = vi.hoisted(() => ({
  auth: { getSession: vi.fn(), getUser: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn() },
  rpc: vi.fn(),
  listeners: new Set<(event: string, session: unknown) => void>(),
}));
vi.mock("@/utils/supabase/client", () => ({ supabase: { auth, rpc } }));

import { UserProvider, useUserContext } from "@/contexts/UserContext";
import { deleteOwnAccount } from "@/data/account";

const ANN = { id: "ann", email: "ann@example.com", updated_at: "2026-12-01T00:00:00Z" };
const BOB = { id: "bob", email: "bob@example.com", updated_at: "2026-12-01T00:00:00Z" };
const GONE = { data: { user: null }, error: { status: 403, code: "user_not_found" } };

let session: { access_token: string; user: typeof ANN } | null;
const signIn = (user: typeof ANN) => (session = { access_token: `token of ${user.id}`, user });
const tell = (event: string) => listeners.forEach((listener) => listener(event, session));

const Who = () => <p>{useUserContext().user?.email ?? "nobody"}</p>;
const who = () => screen.getByRole("paragraph").textContent;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

async function open() {
  render(
    <UserProvider>
      <Who />
    </UserProvider>,
  );
  await wait(100);
}

let visibility = "visible";
async function show(state: "visible" | "hidden") {
  visibility = state;
  act(() => void document.dispatchEvent(new Event("visibilitychange", { bubbles: true })));
  await wait(0);
}
async function comeBack() {
  await show("hidden");
  await show("visible");
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  listeners.clear();
  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
  signIn(ANN);
  auth.getSession.mockImplementation(async () => ({ data: { session }, error: null }));
  auth.getUser.mockImplementation(async () => ({ data: { user: session?.user ?? null }, error: null }));
  auth.signOut.mockImplementation(async () => {
    session = null;
    tell("SIGNED_OUT");
    return { error: null };
  });
  auth.onAuthStateChange.mockImplementation((listener) => {
    listeners.add(listener);
    setTimeout(() => listener("INITIAL_SESSION", session));
    return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("signs out in this browser only, when the account is gone", async () => {
  auth.getUser.mockResolvedValue(GONE);
  await open();
  expect(who()).toBe("nobody");
  expect(auth.signOut.mock.calls).toEqual([[{ scope: "local" }]]);
});

it("asks again when the tab comes back to the front", async () => {
  await open();
  await wait(60_000);
  expect(auth.getUser).toHaveBeenCalledTimes(1);
  auth.getUser.mockResolvedValue(GONE);
  await show("hidden");
  await wait(60_000);
  expect(auth.getUser).toHaveBeenCalledTimes(1);
  await show("visible");
  expect(who()).toBe("nobody");
});

it("asks once for many returns in a row, and not while the tab is behind another", async () => {
  await open();
  for (let i = 0; i < 5; i++) await comeBack();
  expect(auth.getUser).toHaveBeenCalledTimes(1);
  await wait(10_000);
  expect(auth.getUser).toHaveBeenCalledTimes(2);
  await wait(60_000);
  expect(auth.getUser).toHaveBeenCalledTimes(2);

  await comeBack();
  expect(auth.getUser).toHaveBeenCalledTimes(3);
  await comeBack();
  await show("hidden");
  await wait(60_000);
  expect(auth.getUser).toHaveBeenCalledTimes(3);
  await show("visible");
  expect(auth.getUser).toHaveBeenCalledTimes(4);
});

it("asks nothing for someone who isn't signed in", async () => {
  session = null;
  await open();
  await wait(60_000);
  await comeBack();
  await wait(60_000);
  expect(auth.getUser).not.toHaveBeenCalled();
});

it("shows an email changed elsewhere", async () => {
  await open();
  await wait(60_000);
  auth.getUser.mockResolvedValue({ data: { user: { ...ANN, email: "new@example.com", updated_at: "2026-12-02T00:00:00Z" } }, error: null });
  await comeBack();
  expect(who()).toBe("new@example.com");
});

it.each([
  ["another error", async () => ({ data: { user: null }, error: { status: 403, code: "bad_jwt" } })],
  ["no connection", async () => ({ data: { user: null }, error: { status: 0, code: undefined } })],
  ["an answer that can't be read", async () => Promise.reject(new TypeError("null"))],
  ["an answer without an account", async () => ({ data: { user: {} }, error: null })],
])("stays signed in after %s", async (_, answer) => {
  auth.getUser.mockImplementation(answer);
  await open();
  await wait(60_000);
  await comeBack();
  expect(auth.getUser).toHaveBeenCalledTimes(2);
  expect(who()).toBe(ANN.email);
  expect(auth.signOut).not.toHaveBeenCalled();
});

it("leaves someone alone who signed in with another account before the answer came", async () => {
  let answer = (_: unknown) => {};
  auth.getUser.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await open();
  signIn(BOB);
  act(() => tell("SIGNED_IN"));
  await act(async () => answer(GONE));
  await wait(0);
  expect(auth.signOut).not.toHaveBeenCalled();
  expect(who()).toBe(BOB.email);
});

it("leaves the sign-out to the Account page while the account is being deleted there", async () => {
  await open();
  await wait(60_000);
  let answer = (_: unknown) => {};
  rpc.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const deletion = deleteOwnAccount();
  auth.getUser.mockResolvedValue(GONE);
  await comeBack();
  expect(auth.signOut).not.toHaveBeenCalled();

  // It failed after all, or signing out did: from then on it asks as ever.
  await act(async () => {
    answer({ error: null });
    await deletion;
  });
  await wait(60_000);
  await comeBack();
  expect(who()).toBe("nobody");
});
