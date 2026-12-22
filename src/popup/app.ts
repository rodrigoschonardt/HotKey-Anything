import { comboLabel, detectMac } from "../shared/keys";
import { sendToTab } from "../shared/messages";
import { deleteBinding, getBindings, siteKey, type Binding } from "../shared/storage";

export type PageSupport =
  | { kind: "ok"; tabId: number; hostname: string }
  | { kind: "unsupported" }
  | { kind: "needs-reload"; hostname: string };

export function isScriptableUrl(url: string | undefined): boolean {
  if (!url) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (!["http:", "https:", "file:"].includes(u.protocol)) return false;
  // Chrome never runs extension content scripts in the Web Store.
  if (u.hostname === "chromewebstore.google.com") return false;
  if (u.hostname === "chrome.google.com" && u.pathname.startsWith("/webstore")) return false;
  return true;
}

/** Works out whether hotkeys can be used on the active tab. */
export async function detectPage(): Promise<PageSupport> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id == null) return { kind: "unsupported" };
  // tab.url is only visible with activeTab (popup opened from the toolbar) or host permissions.
  if (tab.url !== undefined && !isScriptableUrl(tab.url)) return { kind: "unsupported" };
  try {
    const res = await sendToTab(tab.id, { type: "ping" });
    if (res?.ok) return { kind: "ok", tabId: tab.id, hostname: res.hostname };
  } catch {
    // fall through: no content script answered
  }
  if (tab.url === undefined) return { kind: "unsupported" };
  return { kind: "needs-reload", hostname: new URL(tab.url).hostname };
}

export interface PopupDeps {
  /** Closes the popup (window.close in the real extension). */
  close: () => void;
  mac?: boolean;
}

const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { className?: string; dataset?: Record<string, string> } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  const { dataset, ...rest } = props;
  Object.assign(el, rest);
  if (dataset) Object.assign(el.dataset, dataset);
  el.append(...children);
  return el;
};

/**
 * Renders the popup into `root` and keeps it in sync with storage.
 * Returns a cleanup function.
 */
export async function renderPopup(root: HTMLElement, deps: PopupDeps): Promise<() => void> {
  const mac = deps.mac ?? detectMac();
  const page = await detectPage();
  root.replaceChildren();

  const header = h("header", {}, h("h1", { textContent: "Hot Key Anything" }));
  root.append(header);

  if (page.kind === "unsupported") {
    root.append(
      h("p", { className: "notice", dataset: { state: "unsupported" }, textContent: "Hotkeys cannot be used on this page." }),
      h("p", { className: "muted", textContent: "Chrome does not let extensions run on browser pages or the Chrome Web Store." }),
    );
    return () => {};
  }

  header.append(h("div", { className: "site", textContent: page.hostname || "local file" }));

  if (page.kind === "needs-reload") {
    root.append(
      h("p", {
        className: "notice",
        dataset: { state: "needs-reload" },
        textContent: "Hotkeys cannot be used on this page yet.",
      }),
      h("p", {
        className: "muted",
        textContent: "If this tab was open before Hot Key Anything was installed, reload the page and try again.",
      }),
    );
    return () => {};
  }

  const { tabId, hostname } = page;
  const list = h("ul", { className: "bindings" });
  const empty = h("p", { className: "empty", textContent: "No hotkeys for this site yet." });
  const error = h("p", { className: "error", hidden: true });
  const add = h("button", { className: "primary add", type: "button", textContent: "Add hotkey" });
  add.addEventListener("click", async () => {
    try {
      const res = await sendToTab(tabId, { type: "startPick" });
      if (res && !res.ok && res.reason === "busy") {
        showError("Finish or cancel the current pick on the page first (Esc).");
        return;
      }
      deps.close();
    } catch {
      showError("Could not reach the page. Reload it and try again.");
    }
  });
  root.append(list, empty, error, h("footer", {}, add));

  function showError(text: string) {
    error.textContent = text;
    error.hidden = false;
  }

  async function show(binding: Binding, row: HTMLElement) {
    try {
      const res = await sendToTab(tabId, { type: "highlight", id: binding.id });
      row.dataset.missing = res?.found ? "false" : "true";
    } catch {
      row.dataset.missing = "true";
    }
  }

  function renderRow(binding: Binding): HTMLLIElement {
    const status = h("span", { className: "status", textContent: "Not found on this page" });
    const row = h(
      "li",
      { className: "binding", dataset: { id: binding.id } },
      h("kbd", { textContent: comboLabel(binding.combo, mac) }),
      h("span", { className: "label", textContent: binding.label, title: binding.label }),
      status,
    );
    const actions = h("span", { className: "actions" });
    const showBtn = h("button", { type: "button", className: "show", textContent: "Show", title: "Highlight on the page" });
    const repick = h("button", { type: "button", className: "repick", textContent: "Re-pick", title: "Choose a different element" });
    const del = h("button", { type: "button", className: "delete", textContent: "Delete", title: "Delete this hotkey" });
    showBtn.addEventListener("click", () => void show(binding, row));
    row.addEventListener("mouseenter", () => void show(binding, row));
    repick.addEventListener("click", async () => {
      try {
        const res = await sendToTab(tabId, { type: "startPick", rebindId: binding.id });
        if (res && !res.ok) {
          showError(res.reason === "busy" ? "Finish or cancel the current pick on the page first (Esc)." : "This hotkey no longer exists.");
          return;
        }
        deps.close();
      } catch {
        showError("Could not reach the page. Reload it and try again.");
      }
    });
    del.addEventListener("click", async () => {
      await deleteBinding(hostname, binding.id);
      await refresh();
    });
    actions.append(showBtn, repick, del);
    row.append(actions);
    return row;
  }

  async function refresh() {
    const bindings = await getBindings(hostname);
    list.replaceChildren(...bindings.map(renderRow));
    empty.hidden = bindings.length > 0;
    list.hidden = bindings.length === 0;
  }

  const key = siteKey(hostname);
  const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === "sync" && key in changes) void refresh();
  };
  chrome.storage.onChanged.addListener(onChanged);
  await refresh();
  return () => chrome.storage.onChanged.removeListener(onChanged);
}
