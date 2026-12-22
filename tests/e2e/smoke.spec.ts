import { SITE_A, expect, test, waitForContentScript } from "./helpers";

test("extension loads and the fixture page opens", async ({ page, extensionId }) => {
  expect(extensionId).toMatch(/^[a-p]{32}$/);
  await page.goto(`${SITE_A}/index.html`);
  await waitForContentScript(page);
  await expect(page.locator("h1")).toHaveText("Hot Key Anything fixture");
});
