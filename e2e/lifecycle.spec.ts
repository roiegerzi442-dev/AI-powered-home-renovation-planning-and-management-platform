import { expect, test } from "@playwright/test";

test("selecting a quote activates the project; completing it adds it to the property's renovation history", async ({ page }) => {
  await page.goto("/projects/proj-demo-bathroom/quotes");
  await page.getByTestId("select-quote-a").click();
  await page.goto("/projects/proj-demo-bathroom/manage");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "סימון הפרויקט כהושלם" }).click();
  await expect(page.getByText("הפרויקט הושלם ונשמר בהיסטוריית הנכס.")).toBeVisible();
  await page.goto("/properties");
  await page.getByRole("link", { name: "פתיחת פרופיל" }).first().click();
  const history = page.locator("h3", { hasText: "היסטוריית שיפוצים" }).locator("xpath=..");
  await expect(history).toContainText("עבודות:");
  await expect(history).toContainText("קבלן:");
});
