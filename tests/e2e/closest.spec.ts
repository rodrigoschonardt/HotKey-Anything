import { SITE_A, bindViaPopup, expect, test, waitForContentScript } from "./helpers";

test.describe("cards", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto(`${SITE_A}/cards.html`);
    await waitForContentScript(page);
  });

  test("a hotkey clicks the copy in the card under the mouse", async ({ context, extensionId, page }) => {
    await bindViaPopup(context, extensionId, page, '[data-name="card2"] button', "Alt+KeyL");
    const log = page.locator("#log");

    await page.locator('[data-name="card1"] p').hover();
    await page.keyboard.press("Alt+KeyL");
    await expect(log).toHaveText("Like@card1");

    // The page scrolls by one card while the mouse stays still.
    await page.evaluate(() => window.scrollBy(0, 300));
    await page.keyboard.press("Alt+KeyL");
    await expect(log).toHaveText("Like@card2");
    await page.evaluate(() => window.scrollBy(0, 300));
    await page.keyboard.press("Alt+KeyL");
    await expect(log).toHaveText("Like@card3");
  });

  test("with the mouse outside every card, the picked one is clicked", async ({ context, extensionId, page }) => {
    await bindViaPopup(context, extensionId, page, '[data-name="card2"] button', "Alt+KeyL");
    await page.locator("h1").hover();
    await page.keyboard.press("Alt+KeyL");
    await expect(page.locator("#log")).toHaveText("Like@card2");
  });

  test("in nested comments, the comment under the mouse wins", async ({ context, extensionId, page }) => {
    await bindViaPopup(context, extensionId, page, '[data-name="first"] button', "Alt+KeyR");
    const log = page.locator("#log");
    await page.getByText("Outer comment").hover();
    await page.keyboard.press("Alt+KeyR");
    await expect(log).toHaveText("Reply@outer");
    await page.getByText("Second reply").hover();
    await page.keyboard.press("Alt+KeyR");
    await expect(log).toHaveText("Reply@second");
  });
});

test("while typing, the editor with the text cursor wins over the mouse", async ({ context, extensionId, page }) => {
  await page.goto(`${SITE_A}/editors.html`);
  await waitForContentScript(page);
  await bindViaPopup(context, extensionId, page, '[data-name="second"] button[title="Realce"]', "Alt+KeyR");
  await page.locator('[data-name="first"] .sa-editor').click();
  await page.locator('[data-name="second"] .sa-editor').hover();
  await page.keyboard.press("Alt+KeyR");
  await expect(page.locator("#log")).toHaveText("pre@first");
});

test("works when the page removes the button's title while hovered (reported case)", async ({ context, extensionId, page }) => {
  await page.goto(`${SITE_A}/tooltips.html`);
  await waitForContentScript(page);
  await bindViaPopup(context, extensionId, page, '[data-name="second"] .sa_pre_icon', "Alt+KeyR");
  for (const name of ["first", "third", "second"]) {
    await page.locator(`[data-name="${name}"] .sa-editor`).click();
    await page.keyboard.press("Alt+KeyR");
    await expect(page.locator("#log")).toHaveText(`pre@${name}`);
  }
});
