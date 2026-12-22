import { ALT_N, SITE_A, SITE_B, accessibleText, bindViaPopup, expect, openPopup, test, waitForContentScript } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto(`${SITE_A}/index.html`);
  await waitForContentScript(page);
});

test("pick → bind Alt+N → reload → Alt+N clicks exactly once", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");
  // The pick click itself must not have reached the page.
  await expect(page.locator("#count")).toHaveText("0");

  await page.reload();
  await waitForContentScript(page);
  await page.keyboard.press("Alt+KeyN");
  await expect(page.locator("#count")).toHaveText("1");
  await page.waitForTimeout(200);
  await expect(page.locator("#count")).toHaveText("1");
});

test("a plain-key binding does not fire while typing, but does elsewhere", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, ".counter-btn", "KeyG");
  await page.locator("#field").click();
  await page.keyboard.type("gg");
  await expect(page.locator("#field")).toHaveValue("gg");
  await expect(page.locator("#count")).toHaveText("0");

  await page.locator("h1").click();
  await page.keyboard.press("KeyG");
  await expect(page.locator("#count")).toHaveText("1");
});

test("holding a bound key clicks once", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");
  await page.keyboard.down("Alt");
  await page.keyboard.down("KeyN");
  // Synthetic auto-repeat events.
  const cdp = await context.newCDPSession(page);
  for (let i = 0; i < 3; i++) {
    await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", code: "KeyN", key: "n", modifiers: 1, autoRepeat: true, windowsVirtualKeyCode: 78 });
  }
  await page.keyboard.up("KeyN");
  await page.keyboard.up("Alt");
  await expect(page.locator("#count")).toHaveText("1");
});

test("a binding on a re-rendered list item still fires", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, '[data-testid="item-B"]', "Alt+KeyB");
  await page.waitForTimeout(600); // several re-renders replace the bound node
  await page.keyboard.press("Alt+KeyB");
  await expect(page.locator("#b-count")).toHaveText("1");
});

test("deleting from the popup stops the binding", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");
  const popup = await openPopup(context, extensionId, page);
  await expect(popup.locator("li.binding")).toHaveCount(1);
  await expect(popup.locator("li.binding kbd")).toHaveText(ALT_N);
  await expect(popup.locator("li.binding .label")).toHaveText("Count");
  await popup.getByRole("button", { name: "Delete" }).click();
  await expect(popup.getByText("No hotkeys for this site yet.")).toBeVisible();
  await popup.close();

  await page.keyboard.press("Alt+KeyN");
  await page.waitForTimeout(200);
  await expect(page.locator("#count")).toHaveText("0");
});

test("a binding whose element is gone shows a toast and clicks nothing", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");
  await page.goto(`${SITE_A}/missing.html`);
  await waitForContentScript(page);
  await page.keyboard.press("Alt+KeyN");
  await expect.poll(() => accessibleText(page)).toContain(`${ALT_N}: element not found on this page`);
  // The toast disappears on its own.
  await expect.poll(() => accessibleText(page), { timeout: 5000 }).not.toContain("element not found");
});

test("a binding does not fire on another site", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");
  await page.goto(`${SITE_B}/index.html`);
  await waitForContentScript(page);
  await page.keyboard.press("Alt+KeyN");
  await page.waitForTimeout(200);
  await expect(page.locator("#count")).toHaveText("0");
  expect(await accessibleText(page)).not.toContain("element not found");
});

test("Escape cancels pick mode and saves nothing", async ({ context, extensionId, page }) => {
  const popup = await openPopup(context, extensionId, page);
  await Promise.all([popup.waitForEvent("close"), popup.getByRole("button", { name: "Add hotkey" }).click()]);
  await expect.poll(() => accessibleText(page)).toContain("click the element");
  await page.keyboard.press("Escape");
  await expect.poll(() => accessibleText(page)).not.toContain("click the element");
  await page.locator(".counter-btn").click();
  await expect(page.locator("#count")).toHaveText("1"); // page clicks work again
  const again = await openPopup(context, extensionId, page);
  await expect(again.getByText("No hotkeys for this site yet.")).toBeVisible();
});
