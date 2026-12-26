import { test as setup } from "@playwright/test";
import { SAMPLE_STATE, signUp } from "./support";

setup("account with sample data", async ({ page }) => {
  await signUp(page);
  await page.getByLabel("Monthly shopping budget").fill("300");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Look around first").click();
  await page.getByRole("button", { name: "Load sample data" }).click();
  await page.waitForURL("**/overview");
  await page.context().storageState({ path: SAMPLE_STATE });
});
