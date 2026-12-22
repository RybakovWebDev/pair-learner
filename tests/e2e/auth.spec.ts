import { expect, test, type Page, type Route } from "@playwright/test";
import type { Session } from "@supabase/supabase-js";

import { testAccountClient } from "./helpers";

// Signing in happens in the browser. Supabase's answers to the links from emails are stand-ins (with a real session of the
// test account), because nobody reads its mail.
test.use({ storageState: { cookies: [], origins: [] } });

const tabs = (page: Page) => page.getByRole("navigation", { name: "Pages" });

async function newSession(): Promise<Session> {
  const { supabase } = await testAccountClient();
  return (await supabase.auth.getSession()).data.session!;
}

async function answerLinks(page: Page) {
  const session = await newSession();
  const sent: unknown[] = [];
  await page.route("**/auth/v1/verify**", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    sent.push(route.request().postDataJSON());
    return route.fulfill({ json: session });
  });
  return { sent, session };
}

test("an email link signs in, once, and leaves no code in the history", async ({ page }) => {
  const { sent } = await answerLinks(page);
  const counted: string[] = [];
  page.on("request", (request) => request.url().includes("/_vercel/insights/") && counted.push(request.postData() ?? ""));
  await page.goto("/privacy");
  await page.goto("/auth/confirm?token_hash=abc&type=email");
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(tabs(page)).toBeVisible();
  expect(sent).toEqual([expect.objectContaining({ token_hash: "abc", type: "email" })]);
  expect(counted.join()).not.toContain("abc");
  await page.goBack();
  await expect(page).toHaveURL(/\/privacy$/);
});

test("the link for a new password leads to its field on the Account page", async ({ page }) => {
  await answerLinks(page);
  await page.goto("/auth/confirm?token_hash=abc&type=recovery");
  await expect(page).toHaveURL(/\/account\?reset=true$/);
  await expect(page.getByText("Please set your new password")).toBeVisible();
  await expect(page.getByLabel("New password")).toBeFocused();
});

test("signing in with a password opens Learn, and a reload stays signed in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const panel = page.getByRole("dialog");
  await panel.getByLabel("Email").fill(process.env.E2E_EMAIL!);
  await panel.getByLabel("Password", { exact: true }).fill(process.env.E2E_PASSWORD!);
  await panel.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/learn$/);
  await expect(page.getByRole("dialog", { name: "Sign in or register" })).toHaveCount(0);
  // Signing in the first time in this browser starts the tour, once.
  await expect(page.getByRole("dialog", { name: "Welcome to Pair Learner" })).toBeVisible();
  await page.getByRole("button", { name: "Skip tour" }).click();
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tabs(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Start" })).toBeEnabled();
});

test("an email changed on another device shows, also while this browser's copy is older", async ({ page }) => {
  await answerLinks(page);
  await page.goto("/auth/confirm?token_hash=abc&type=email");
  await expect(tabs(page)).toBeVisible();
  await page.route("**/auth/v1/user", async (route) => {
    const response = await route.fetch();
    const user = await response.json();
    await route.fulfill({ response, json: { ...user, email: "changed@example.com", updated_at: new Date(Date.now() + 60_000).toISOString() } });
  });
  await page.goto("/account");
  await expect(page.getByLabel("Email")).toHaveValue("changed@example.com");
});

test.describe("an account deleted on another device", () => {
  test.describe.configure({ timeout: 90_000 });

  const GONE = { status: 403, json: { code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" } };

  async function signedIn(page: Page) {
    await answerLinks(page);
    await page.goto("/auth/confirm?token_hash=abc&type=email");
    await expect(tabs(page)).toBeVisible();
    // Until the page has asked who this is and got its answer, so that a test only sees the questions after it.
    await page.goto("/account", { waitUntil: "networkidle" });
    await expect(page.getByLabel("Email")).toHaveValue(process.env.E2E_EMAIL!);
  }

  /** What the server answers from now on when it's asked who this is. Counts the questions, and keeps how it was signed out. */
  async function answerWith(page: Page, answer: (route: Route) => Promise<void>) {
    const seen = { asked: 0, signedOut: [] as string[] };
    await page.route("**/auth/v1/user", async (route) => {
      await answer(route);
      seen.asked++;
    });
    await page.route("**/auth/v1/logout**", (route) => {
      if (route.request().method() === "POST") seen.signedOut.push(new URL(route.request().url()).search);
      return route.fulfill(GONE);
    });
    return seen;
  }

  /** Another tab in front for a moment, then this one again. */
  const comeBack = (page: Page) =>
    page.evaluate(() => {
      for (const state of ["hidden", "visible"]) {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
        document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
      }
    });

  async function expectSignedOut(page: Page) {
    await expect(page).toHaveURL(/:\d+\/$/, { timeout: 20_000 });
    await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect(tabs(page)).toHaveCount(0);
    expect((await page.context().cookies()).filter((c) => c.name.includes("-auth-token"))).toEqual([]);
  }

  test("ends the sign-in here on a reload", async ({ page }) => {
    await signedIn(page);
    const seen = await answerWith(page, (route) => route.fulfill(GONE));
    await page.reload();
    await expectSignedOut(page);
    expect(seen.signedOut).toEqual(["?scope=local"]);
    // The notice is for whoever deleted the account in this browser.
    await expect(page.getByText("Your account has been deleted.")).toHaveCount(0);
    await page.goto("/account");
    await expectSignedOut(page);
  });

  test("ends the sign-in here on coming back to the open tab", async ({ page }) => {
    await signedIn(page);
    const seen = await answerWith(page, (route) => route.fulfill(GONE));
    await comeBack(page);
    await expectSignedOut(page);
    expect(seen.signedOut).toEqual(["?scope=local"]);
  });

  const others: Record<string, (route: Route) => Promise<void>> = {
    "a 500": (route) => route.fulfill({ status: 500, json: { code: 500, error_code: "unexpected_failure", msg: "Database error" } }),
    "a 429": (route) => route.fulfill({ status: 429, json: { code: 429, error_code: "over_request_rate_limit", msg: "Too many requests" } }),
    "no connection": (route) => route.abort("internetdisconnected"),
    "a paused project": (route) => route.fulfill({ status: 540, contentType: "text/html", body: "<h1>Project paused</h1>" }),
    "a 403 for another reason": (route) => route.fulfill({ status: 403, json: { code: 403, error_code: "bad_jwt", msg: "invalid JWT" } }),
    "a page instead of an answer": (route) => route.fulfill({ status: 200, contentType: "text/html", body: "<h1>Welcome to the hotel's Wi-Fi</h1>" }),
    "an answer without an account": (route) => route.fulfill({ status: 200, json: {} }),
  };
  for (const [name, answer] of Object.entries(others)) {
    test(`isn't assumed after ${name}`, async ({ page }) => {
      await signedIn(page);
      const seen = await answerWith(page, answer);
      await page.reload();
      await expect.poll(() => seen.asked).toBe(1);
      await comeBack(page);
      await expect.poll(() => seen.asked, { timeout: 20_000 }).toBe(2);
      await page.waitForTimeout(500);
      await expect(page).toHaveURL(/\/account$/);
      await expect(page.getByLabel("Email")).toHaveValue(process.env.E2E_EMAIL!);
      await expect(tabs(page)).toBeVisible();
      expect(seen.signedOut).toEqual([]);
    });
  }

  test("isn't the only news: a new email shows on coming back, and what is being typed stays", async ({ page }) => {
    const { session } = await answerLinks(page);
    await signedIn(page);
    await page.getByRole("button", { name: "Change password" }).click();
    const password = page.getByLabel("New password");
    await password.fill("half ty");
    await answerWith(page, (route) =>
      route.fulfill({ json: { ...session.user, email: "changed@example.com", updated_at: new Date(Date.now() + 60_000).toISOString() } }),
    );
    await comeBack(page);
    await expect(page.getByLabel("Email")).toHaveValue("changed@example.com", { timeout: 20_000 });
    await expect(password).toHaveValue("half ty");
    await expect(password).toBeFocused();
  });
});

test("a sign-in that has run out ends as signed out", async ({ page, context }) => {
  await answerLinks(page);
  await page.goto("/auth/confirm?token_hash=abc&type=email");
  await expect(tabs(page)).toBeVisible();

  // The same cookie, but its time is up and it can't be renewed.
  const cookie = (await context.cookies()).find((c) => /-auth-token(\.0)?$/.test(c.name))!;
  const parts = (await context.cookies()).filter((c) => c.name.startsWith(cookie.name.replace(/\.0$/, ""))).sort((a, b) => a.name.localeCompare(b.name));
  const session = JSON.parse(Buffer.from(parts.map((c) => c.value).join("").replace("base64-", ""), "base64url").toString());
  const old = { ...session, expires_at: 1, refresh_token: "gone" };
  await context.clearCookies();
  await context.addCookies([{ ...cookie, name: cookie.name.replace(/\.0$/, ""), value: `base64-${Buffer.from(JSON.stringify({ ...old, user: { id: old.user.id } })).toString("base64url")}` }]);

  await page.goto("/learn");
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await expect(tabs(page)).toHaveCount(0);
});

test("after an email link is sent, its code (or the link itself, pasted) signs in, and a wrong code says so", async ({ page }) => {
  const session = await newSession();
  const asked: Record<string, unknown>[] = [];
  await page.route("**/auth/v1/otp**", (route) => route.fulfill({ json: {} })); // no email is sent
  await page.route("**/auth/v1/verify**", (route) => {
    const body = route.request().postDataJSON();
    asked.push(body);
    return body.token === "000000" ? route.fulfill({ status: 403, json: { code: 403, error_code: "otp_expired", msg: "Token has expired or is invalid" } }) : route.fulfill({ json: session });
  });
  const send = async () => {
    await page.goto("/");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const panel = page.getByRole("dialog");
    await panel.getByRole("tab", { name: "Email link" }).click();
    await panel.getByLabel("Email").fill("someone@example.com");
    await panel.getByRole("button", { name: "Send email link" }).click();
    await expect(panel.getByText("We sent a link to someone@example.com.")).toBeVisible();
    return panel;
  };

  let panel = await send();
  await panel.getByLabel("Code").fill("000000");
  await panel.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(panel.getByText("Token has expired or is invalid")).toBeVisible();
  await panel.getByLabel("Code").fill(" 123 456 ");
  await panel.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/learn$/);
  expect(asked.at(-1)).toMatchObject({ email: "someone@example.com", token: "123456", type: "email" });

  await page.context().clearCookies();
  await page.evaluate(() => localStorage.clear());
  panel = await send();
  await panel.getByLabel("Code").fill("https://pairlearner.app/auth/confirm?token_hash=abc%2Bdef&type=magiclink");
  await panel.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/learn$/);
  expect(asked.at(-1)).toMatchObject({ token_hash: "abc+def", type: "magiclink" });
});

test("the code form goes back to the email field, to send another", async ({ page }) => {
  await page.route("**/auth/v1/otp**", (route) => route.fulfill({ json: {} }));
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("tab", { name: "Email link" }).click();
  await panel.getByLabel("Email").fill("someone@example.com");
  await panel.getByRole("button", { name: "Send email link" }).click();
  await panel.getByRole("button", { name: "Use another email or send a new one" }).click();
  await expect(panel.getByLabel("Email")).toHaveValue("someone@example.com");
  await expect(panel.getByLabel("Code")).toHaveCount(0);
});
