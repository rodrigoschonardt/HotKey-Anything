import { test as base, chromium, expect, type BrowserContext, type Page } from "@playwright/test";
import { fileURLToPath } from "node:url";

const EXT = fileURLToPath(new URL("../../dist", import.meta.url));

/** Two hostnames served by the same fixture server: two different "sites". */
export const SITE_A = "http://localhost:4173";
export const SITE_B = "http://127.0.0.1:4173";

type Fixtures = { context: BrowserContext; extensionId: string; page: Page };

export const test = base.extend<Fixtures>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext("", {
      channel: "chromium",
      headless: true,
      args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    let [sw] = context.serviceWorkers();
    if (!sw) sw = await context.waitForEvent("serviceworker");
    await use(sw.url().split("/")[2]);
  },
  page: async ({ context }, use) => {
    const page = context.pages()[0] ?? (await context.newPage());
    await use(page);
  },
});

export { expect };

/** How the extension labels Alt+N on this platform. */
export const ALT_N = process.platform === "darwin" ? "⌥N" : "Alt+N";

/** Waits until the content script answers (it loads at document_idle). */
export async function waitForContentScript(page: Page): Promise<void> {
  await expect
    .poll(() => page.evaluate(() => document.readyState), { timeout: 5000 })
    .toBe("complete");
  await page.waitForTimeout(150);
}

/**
 * Opens the popup for `page`. The popup is opened as a tab, then `page` is made
 * the active tab and the popup is reloaded so its "active tab" query sees `page`.
 */
export async function openPopup(context: BrowserContext, extensionId: string, page: Page): Promise<Page> {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/src/popup/index.html`);
  await page.bringToFront();
  await popup.reload();
  await popup.locator("h1").waitFor();
  return popup;
}

/** Text of the page's accessibility tree, which includes the extension's closed shadow root. */
export async function accessibleText(page: Page): Promise<string> {
  const cdp = await page.context().newCDPSession(page);
  const { nodes } = (await cdp.send("Accessibility.getFullAXTree")) as {
    nodes: { name?: { value?: string } }[];
  };
  await cdp.detach();
  return nodes.map((n) => n.name?.value ?? "").join(" ").replace(/\s+/g, " ");
}

/** Full bind flow through the real popup: Add hotkey → click element → press combo → Enter. */
export async function bindViaPopup(
  context: BrowserContext,
  extensionId: string,
  page: Page,
  target: string,
  combo: string,
): Promise<void> {
  const popup = await openPopup(context, extensionId, page);
  await Promise.all([popup.waitForEvent("close"), popup.getByRole("button", { name: "Add hotkey" }).click()]);
  await expect.poll(() => accessibleText(page)).toContain("click the element you want to bind");
  await page.locator(target).first().click();
  await expect.poll(() => accessibleText(page)).toContain("Press the key combination");
  await page.keyboard.press(combo);
  await expect.poll(() => accessibleText(page)).toContain("Press Enter to save");
  await page.keyboard.press("Enter");
  await expect.poll(() => accessibleText(page)).toContain("Saved:");
}
