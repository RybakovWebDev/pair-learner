import { expect, test, type Page } from "@playwright/test";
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
  await expect(panel).toHaveCount(0);
  await page.reload();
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
