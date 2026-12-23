import { expect, test } from "@playwright/test";

import { LANGUAGES, pathIn } from "../../src/i18n/languages";

// Google Play links to /delete-account and /privacy: both have to open for anyone, without the app or an account.
test.use({ storageState: { cookies: [], origins: [] } });

const EMAIL = "pairlearner.contact@gmail.com";

test("how to delete an account can be read without signing in", async ({ page }) => {
  await page.goto("/delete-account");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Delete your Pair Learner account");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "In the app",
    "On this website",
    "By email",
    "What is deleted",
    "What stays for a while",
    "Only want to delete your words?",
  ]);
  await expect(page.getByRole("main").getByRole("link", { name: "Account", exact: true })).toHaveAttribute("href", "/account");
  await expect(page.getByRole("link", { name: EMAIL })).toHaveAttribute("href", `mailto:${EMAIL}`);
  await expect(page).toHaveURL(/\/delete-account$/); // nothing sends a visitor without an account away
});

for (const from of ["/support", "/privacy", "/de/support", "/de/privacy"])
  test(`${from} leads to it`, async ({ page }) => {
    await page.goto(from);
    const german = from.startsWith("/de/");
    const title = german ? "Dein Pair-Learner-Konto löschen" : "Delete your Pair Learner account";
    await page.getByRole("link", { name: title }).click();
    await expect(page).toHaveURL(german ? /\/de\/delete-account$/ : /localhost:\d+\/delete-account$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  });

test("both pages are in the site as built in every language, and the policy names Android", async ({ request }) => {
  for (const { code } of LANGUAGES) {
    const policy = await (await request.get(pathIn(code, "/privacy"))).text();
    expect(policy.match(/<header><h1>[^]*?<\/header>/)?.[0], code).toContain("Android");
    expect(policy, code).toContain(`href="${pathIn(code, "/delete-account")}"`);
    const page = await request.get(pathIn(code, "/delete-account"));
    expect(page.status(), code).toBe(200);
    expect(await page.text(), code).toContain(`mailto:${EMAIL}`);
  }
});

test("the policy says what Android's backup and Google's software do", async ({ page }) => {
  await page.goto("/privacy");
  await expect(page.getByRole("heading", { name: "Android’s backup" })).toBeVisible();
  await expect(page.getByText("turn off “Back up my words” in Settings")).toBeVisible();
  await expect(page.getByText("On Android, Google sign-in uses Google’s own software on your phone.")).toBeVisible();
  await expect(page.getByText("“Delete account, keep words on this phone”")).toBeVisible();
});
