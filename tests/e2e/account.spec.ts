import { expect, test } from "@playwright/test";

import { credentials, FIXTURE_PAIRS, testAccountClient } from "./helpers";

test("shows the account email and can cancel editing", async ({ page }) => {
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Account", exact: true })).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(credentials().email);

  for (const name of ["Change email", "Change password"]) {
    await page.getByRole("button", { name }).click();
    await expect(page.getByRole("button", { name: "Save" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name })).toBeVisible();
  }
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(credentials().email);
});

test("cancelling 'delete all' keeps the data", async ({ page }) => {
  await page.goto("/account");
  await page.getByRole("button", { name: "Delete all word pairs" }).click();
  await expect(page.getByText("Delete all word pairs?")).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByText("Delete all word pairs?")).toBeHidden();

  const { supabase } = await testAccountClient();
  const { count } = await supabase.from("word-pairs").select("*", { count: "exact", head: true });
  expect(count).toBeGreaterThanOrEqual(FIXTURE_PAIRS.length);
});

// Never confirmed: these would really sign out everywhere, or delete the test account.
test("cancelling 'Sign out' and 'Delete my account' changes nothing", async ({ page }) => {
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete your account?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: "Delete my account" })).toBeFocused();

  await page.reload();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue(credentials().email);
});

test.describe("logged out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("protected pages redirect to the homepage", async ({ page }) => {
    for (const path of ["/learn", "/edit", "/account"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/$/);
    }
  });

  // Changed 2026-12-07: emails over 35 characters were cut off in the field and rejected by the server.
  test("accepts emails longer than 35 characters", async ({ page }) => {
    const email = `e2e-long-address-${"x".repeat(20)}@example.com`; // 49 characters, no such account
    await page.goto("/");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    const field = page.getByRole("textbox", { name: "Email" });
    await field.pressSequentially(email);
    await expect(field).toHaveValue(email);
    await page.getByRole("textbox", { name: "Password" }).fill("definitely-wrong-password");
    await page.getByRole("dialog").getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByText(/invalid login credentials/i)).toBeVisible();
    await expect(page.getByText(/must be between 5 and/i)).toBeHidden();
  });

  test("a wrong password shows an error", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("textbox", { name: "Email" }).fill(credentials().email);
    await page.getByRole("textbox", { name: "Password" }).fill("definitely-wrong-password");
    await page.getByRole("dialog").getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByText(/invalid login credentials/i)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Pages" })).toBeHidden();
  });
});
