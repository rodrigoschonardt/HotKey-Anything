import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isScriptableUrl, renderPopup } from "../../src/popup/app";
import type { ContentMessage } from "../../src/shared/messages";
import { addBinding, getBindings, type Binding } from "../../src/shared/storage";
import { installFakeChrome, type FakeChrome } from "./helpers/fakeChrome";

const HOST = "example.com";
const flush = () => new Promise((r) => setTimeout(r, 0));
const b = (id: string, code: string, label: string): Binding => ({
  id,
  combo: { code, ctrl: false, alt: true, shift: false, meta: false },
  label,
  locator: { tag: "button", cssPath: `#${id}` },
  createdAt: 1,
});

let fake: FakeChrome;
let root: HTMLElement;
let close: ReturnType<typeof vi.fn<() => void>>;
let cleanup: () => void = () => {};
/** What the fake content script answers, per message type. */
let replies: Partial<Record<ContentMessage["type"], unknown>>;

function setTab(url: string | undefined, contentScript = true) {
  fake.chrome.tabs.query.mockResolvedValue([{ id: 7, url } as chrome.tabs.Tab]);
  fake.chrome.tabs.sendMessage.mockImplementation(async (_id: number, msg: unknown) => {
    if (!contentScript) throw new Error("Could not establish connection. Receiving end does not exist.");
    return replies[(msg as ContentMessage).type];
  });
}

const text = () => root.textContent!.replace(/\s+/g, " ");
const row = (id: string) => root.querySelector<HTMLElement>(`li[data-id="${id}"]`)!;
const sent = () => fake.chrome.tabs.sendMessage.mock.calls.map((c) => c[1]);

beforeEach(() => {
  fake = installFakeChrome();
  document.body.innerHTML = `<div id="app"></div>`;
  root = document.getElementById("app")!;
  close = vi.fn<() => void>();
  replies = { ping: { ok: true, hostname: HOST }, startPick: { ok: true }, highlight: { found: true } };
});
afterEach(() => cleanup());

/** `null` simulates a hidden tab.url (popup not opened from the toolbar). */
async function open(url: string | null = `https://${HOST}/page`, contentScript = true) {
  setTab(url ?? undefined, contentScript);
  cleanup = await renderPopup(root, { close, mac: false });
}

describe("popup: listing", () => {
  it("lists the site's bindings with combo and label", async () => {
    await addBinding(HOST, b("n", "KeyN", "Next"));
    await addBinding(HOST, b("l", "KeyL", "Like"));
    await addBinding("other.org", b("x", "KeyX", "Elsewhere"));
    await open();
    expect(text()).toContain(HOST);
    expect(root.querySelectorAll("li.binding")).toHaveLength(2);
    expect(row("n").querySelector("kbd")!.textContent).toBe("Alt+N");
    expect(row("n").querySelector(".label")!.textContent).toBe("Next");
    expect(text()).not.toContain("Elsewhere");
  });

  it("shows an empty state with Add hotkey", async () => {
    await open();
    expect(text()).toContain("No hotkeys for this site yet.");
    expect(root.querySelector("button.add")).not.toBeNull();
  });

  it("explains unsupported pages", async () => {
    await open("chrome://extensions/");
    expect(root.querySelector('[data-state="unsupported"]')).not.toBeNull();
    expect(text()).toContain("Hotkeys cannot be used on this page.");
    expect(root.querySelector("button.add")).toBeNull();
  });

  it("suggests reloading when no content script answers", async () => {
    await open(`https://${HOST}/`, false);
    expect(root.querySelector('[data-state="needs-reload"]')).not.toBeNull();
    expect(text()).toContain("reload the page");
  });

  it("works when tab.url is hidden (no activeTab), using the content script's hostname", async () => {
    await addBinding(HOST, b("n", "KeyN", "Next"));
    await open(null);
    expect(root.querySelectorAll("li.binding")).toHaveLength(1);
  });

  it("treats a hidden URL with no content script as unsupported", async () => {
    await open(null, false);
    expect(root.querySelector('[data-state="unsupported"]')).not.toBeNull();
  });

  it("refreshes when storage changes while open", async () => {
    await open();
    await addBinding(HOST, b("n", "KeyN", "Next"));
    await flush();
    expect(root.querySelectorAll("li.binding")).toHaveLength(1);
  });
});

describe("popup: actions", () => {
  beforeEach(async () => {
    await addBinding(HOST, b("n", "KeyN", "Next"));
    await addBinding(HOST, b("l", "KeyL", "Like"));
  });

  it("Add hotkey starts pick mode on the tab and closes the popup", async () => {
    await open();
    root.querySelector<HTMLButtonElement>("button.add")!.click();
    await flush();
    expect(sent()).toContainEqual({ type: "startPick" });
    expect(close).toHaveBeenCalledOnce();
  });

  it("Add hotkey reports a busy page instead of closing", async () => {
    replies.startPick = { ok: false, reason: "busy" };
    await open();
    root.querySelector<HTMLButtonElement>("button.add")!.click();
    await flush();
    expect(close).not.toHaveBeenCalled();
    expect(text()).toContain("Finish or cancel");
  });

  it("Delete removes the binding from storage and the list", async () => {
    await open();
    row("n").querySelector<HTMLButtonElement>("button.delete")!.click();
    await flush();
    await flush();
    expect((await getBindings(HOST)).map((x) => x.id)).toEqual(["l"]);
    expect(root.querySelectorAll("li.binding")).toHaveLength(1);
  });

  it("Show asks the page to highlight the element", async () => {
    await open();
    row("n").querySelector<HTMLButtonElement>("button.show")!.click();
    await flush();
    expect(sent()).toContainEqual({ type: "highlight", id: "n" });
    expect(row("n").dataset.missing).toBe("false");
  });

  it("hovering a row also highlights", async () => {
    await open();
    row("l").dispatchEvent(new MouseEvent("mouseenter"));
    await flush();
    expect(sent()).toContainEqual({ type: "highlight", id: "l" });
  });

  it("marks a binding not found on this page", async () => {
    replies.highlight = { found: false };
    await open();
    row("n").querySelector<HTMLButtonElement>("button.show")!.click();
    await flush();
    expect(row("n").dataset.missing).toBe("true");
    expect(row("n").querySelector(".status")!.textContent).toBe("Not found on this page");
  });

  it("Re-pick starts pick mode for that binding and closes the popup", async () => {
    await open();
    row("l").querySelector<HTMLButtonElement>("button.repick")!.click();
    await flush();
    expect(sent()).toContainEqual({ type: "startPick", rebindId: "l" });
    expect(close).toHaveBeenCalledOnce();
  });
});

describe("isScriptableUrl", () => {
  it.each([
    ["https://example.com/", true],
    ["http://localhost:3000/x", true],
    ["file:///tmp/a.html", true],
    ["chrome://extensions/", false],
    ["chrome-extension://abc/popup.html", false],
    ["https://chromewebstore.google.com/detail/x", false],
    ["https://chrome.google.com/webstore/category", false],
    ["about:blank", false],
    [undefined, false],
  ])("%s -> %s", (url, ok) => expect(isScriptableUrl(url)).toBe(ok));
});
