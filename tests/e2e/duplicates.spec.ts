import { SITE_A, bindViaPopup, expect, test, waitForContentScript } from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto(`${SITE_A}/editors.html`);
  await waitForContentScript(page);
});

test("the 2nd of two identical toolbars still fires after ids are regenerated", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, '[data-name="second"] button[title="Realce"]', "Alt+KeyR");
  const idsBefore = await page.locator(".editor").evaluateAll((els) => els.map((e) => e.id));

  await page.reload();
  await waitForContentScript(page);
  const idsAfter = await page.locator(".editor").evaluateAll((els) => els.map((e) => e.id));
  expect(idsAfter).not.toEqual(idsBefore);

  await page.locator('[data-name="second"] .sa-editor').click(); // typing in the editor, like a real user
  await page.keyboard.press("Alt+KeyR");
  await expect(page.locator("#log")).toHaveText("pre@second");
});

test("a link picked while the page marks it hovered still fires after reload", async ({ context, extensionId, page }) => {
  await bindViaPopup(context, extensionId, page, 'a.btn[href="#two"]', "Alt+KeyO");
  await page.reload();
  await waitForContentScript(page);
  await page.mouse.move(0, 0);
  await page.keyboard.press("Alt+KeyO");
  await expect(page.locator("#log")).toHaveText("open#two");
});
