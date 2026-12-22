import { SITE_A, accessibleText, bindViaPopup, expect, openPopup, test, waitForContentScript } from "./helpers";

test("popup lists bindings, Show highlights, missing ones are marked", async ({ context, extensionId, page }) => {
  await page.goto(`${SITE_A}/index.html`);
  await waitForContentScript(page);
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");

  let popup = await openPopup(context, extensionId, page);
  await expect(popup.locator(".site")).toHaveText("localhost");
  await popup.getByRole("button", { name: "Show" }).click();
  await expect(popup.locator("li.binding")).toHaveAttribute("data-missing", "false");
  await popup.close();

  await page.goto(`${SITE_A}/missing.html`);
  await waitForContentScript(page);
  popup = await openPopup(context, extensionId, page);
  await popup.getByRole("button", { name: "Show" }).click();
  await expect(popup.locator("li.binding")).toHaveAttribute("data-missing", "true");
  await expect(popup.getByText("Not found on this page")).toBeVisible();
});

test("re-pick keeps the combo and changes the target", async ({ context, extensionId, page }) => {
  await page.goto(`${SITE_A}/index.html`);
  await waitForContentScript(page);
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");

  const popup = await openPopup(context, extensionId, page);
  await Promise.all([popup.waitForEvent("close"), popup.getByRole("button", { name: "Re-pick" }).click()]);
  await expect.poll(() => accessibleText(page)).toContain("Re-pick the element for");
  await page.locator('[data-testid="item-B"]').click();
  await expect.poll(() => accessibleText(page)).toContain("now clicks");

  await page.keyboard.press("Alt+KeyN");
  await expect(page.locator("#b-count")).toHaveText("1");
  await expect(page.locator("#count")).toHaveText("0");
});

test("popup on a site without bindings shows the empty state", async ({ context, extensionId, page }) => {
  await page.goto(`${SITE_A}/missing.html`);
  await waitForContentScript(page);
  const popup = await openPopup(context, extensionId, page);
  await expect(popup.getByText("No hotkeys for this site yet.")).toBeVisible();
  await expect(popup.getByRole("button", { name: "Add hotkey" })).toBeVisible();
});

test("popup on chrome://extensions explains hotkeys are unavailable", async ({ context, extensionId, page }) => {
  await page.goto("chrome://extensions/");
  const popup = await openPopup(context, extensionId, page);
  await expect(popup.getByText("Hotkeys cannot be used on this page.")).toBeVisible();
  await expect(popup.getByRole("button", { name: "Add hotkey" })).toHaveCount(0);
});
