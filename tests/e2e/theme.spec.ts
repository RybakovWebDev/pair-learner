import { expect, test } from "@playwright/test";

// The theme toggle stores the choice in the `color-theme` cookie (js-cookie), and the server reads it on the next load.
test.use({ storageState: { cookies: [], origins: [] } });

test("the theme toggle switches themes, and the choice survives a reload", async ({ page, context }) => {
  const theme = async () => (await context.cookies()).find((c) => c.name === "color-theme")?.value;
  const html = page.locator("html");

  await page.goto("/");
  await expect(html).toHaveAttribute("data-color-theme", "dark"); // the default

  await page.getByRole("button", { name: "Darkmode toggle" }).click();
  await expect(html).toHaveAttribute("data-color-theme", "light");
  await expect.poll(theme).toBe("light");

  await page.reload();
  await expect(html).toHaveAttribute("data-color-theme", "light");

  await page.getByRole("button", { name: "Darkmode toggle" }).click();
  await expect(html).toHaveAttribute("data-color-theme", "dark");
  await expect.poll(theme).toBe("dark");
});

test("the Automatic theme follows the device, also while the page is open and after a reload", async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/settings");
  const dark = await background(); // the default, whatever the device says

  await page.getByText("Automatic", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-color-theme", "auto");
  await expect.poll(background).not.toBe(dark);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(background).toBe(dark);

  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(page.getByRole("radio", { name: "Automatic" })).toBeChecked();
  expect(await background()).not.toBe(dark);

  // The header's toggle switches away from what shows now.
  await page.getByRole("button", { name: "Darkmode toggle" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-color-theme", "dark");
});
