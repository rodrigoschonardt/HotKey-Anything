import type { Page } from "@playwright/test";
import { ALT_N, SITE_A, accessibleText, bindViaPopup, expect, openPopup, test, waitForContentScript } from "./helpers";

async function open(page: Page, path: string) {
  await page.goto(`${SITE_A}/${path}`);
  await waitForContentScript(page);
}

test("one combination works on two pages, and alerts when both elements are on the same page", async ({ context, extensionId, page }) => {
  await open(page, "index.html");
  await bindViaPopup(context, extensionId, page, ".counter-btn", "Alt+KeyN");
  await open(page, "editors.html");
  await bindViaPopup(context, extensionId, page, 'a.btn[href="#two"]', "Alt+KeyN");

  // Each page clicks its own element.
  await page.keyboard.press("Alt+KeyN");
  await expect(page.locator("#log")).toHaveText("open#two");
  await open(page, "index.html");
  await page.keyboard.press("Alt+KeyN");
  await expect(page.locator("#count")).toHaveText("1");
  expect(await accessibleText(page)).not.toContain("conflict on this page");

  // Bind a second element on this page, keeping both.
  const popup = await openPopup(context, extensionId, page);
  await Promise.all([popup.waitForEvent("close"), popup.getByRole("button", { name: "Add hotkey" }).click()]);
  await expect.poll(() => accessibleText(page)).toContain("click the element you want to bind");
  await page.locator('[data-testid="item-B"]').click();
  await expect.poll(() => accessibleText(page)).toContain("Press the key combination");
  await page.keyboard.press("Alt+KeyN");
  await expect.poll(() => accessibleText(page)).toContain("It already clicks “Count” on this page");
  // The prompt is in a closed shadow root, so click its button by position.
  const cdp = await context.newCDPSession(page);
  const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
    nodes: { name?: { value?: string }; role?: { value?: string }; backendDOMNodeId?: number }[];
  };
  const keep = nodes.find((n) => n.role?.value === "button" && n.name?.value === "Keep both")!;
  const { model } = await cdp.send("DOM.getBoxModel", { backendNodeId: keep.backendDOMNodeId });
  const [x1, y1, , , x2, y2] = model.border;
  await page.mouse.click((x1 + x2) / 2, (y1 + y2) / 2);
  await expect.poll(() => accessibleText(page)).toContain("Saved:");

  await page.keyboard.press("Alt+KeyN");
  await expect.poll(() => accessibleText(page)).toContain(`${ALT_N}: conflict on this page between “Count” and “Item B”`);
  await expect(page.locator("#count")).toHaveText("1");
  await expect(page.locator("#b-count")).toHaveText("0");
});
