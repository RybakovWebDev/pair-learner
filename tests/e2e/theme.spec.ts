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
