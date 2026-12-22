import { comboFromEvent, comboLabel, detectMac, hasCommandModifier } from "../shared/keys";
import { resolveLocator } from "../shared/locator";
import { findByCombo, getBindings, parseSiteItem, siteKey, type Binding } from "../shared/storage";
import { clickElement } from "./click";
import type { Overlay } from "./overlay";

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "submit",
  "reset",
  "checkbox",
  "radio",
  "range",
  "color",
  "file",
  "image",
  "hidden",
]);

/** True when key presses on this element are typing (text fields, selects, contenteditable). */
export function isEditable(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") return !NON_TEXT_INPUT_TYPES.has(((el as HTMLInputElement).type || "text").toLowerCase());
  if ((el as HTMLElement).isContentEditable) return true;
  // jsdom lacks isContentEditable; also covers inherited contenteditable.
  return !!el.closest('[contenteditable]:not([contenteditable="false"])');
}

function deepActiveElement(doc: Document): Element | null {
  let el: Element | null = doc.activeElement;
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

export interface ActivatorDeps {
  hostname: string;
  overlay: Overlay;
  /** True while pick mode / key capture runs: bindings must not fire. */
  isPicking: () => boolean;
  win?: Window;
  mac?: boolean;
}

/**
 * Listens for bound key combinations and clicks the bound element.
 * The keydown listener is registered only while the site has bindings.
 */
export class Activator {
  bindings: Binding[] = [];
  private listening = false;
  private readonly win: Window;
  private readonly mac: boolean;
  private readonly key: string;

  constructor(private readonly deps: ActivatorDeps) {
    this.win = deps.win ?? window;
    this.mac = deps.mac ?? detectMac();
    this.key = siteKey(deps.hostname);
  }

  get isListening(): boolean {
    return this.listening;
  }

  async start(): Promise<void> {
    chrome.storage.onChanged.addListener(this.onStorageChanged);
    this.setBindings(await getBindings(this.deps.hostname));
  }

  stop(): void {
    chrome.storage.onChanged.removeListener(this.onStorageChanged);
    this.setBindings([]);
  }

  setBindings(bindings: Binding[]): void {
    this.bindings = bindings;
    if (bindings.length && !this.listening) {
      this.win.addEventListener("keydown", this.onKeyDown, true);
      this.listening = true;
    } else if (!bindings.length && this.listening) {
      this.win.removeEventListener("keydown", this.onKeyDown, true);
      this.listening = false;
    }
  }

  private readonly onStorageChanged = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
    if (areaName !== "sync" || !(this.key in changes)) return;
    this.setBindings(parseSiteItem(changes[this.key].newValue));
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (this.deps.isPicking()) return;
    const combo = comboFromEvent(e);
    if (!combo) return;
    const binding = findByCombo(this.bindings, combo);
    if (!binding) return;

    const doc = this.win.document;
    const focus = e.target instanceof Element && e.target !== doc.body ? e.target : deepActiveElement(doc);
    // composedPath()[0] reaches into open shadow roots (e.g. web-component text fields).
    const origin = (e.composedPath()[0] as Element | undefined) ?? focus;
    if ((isEditable(origin instanceof Element ? origin : null) || isEditable(focus)) && !hasCommandModifier(combo)) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return; // held down: click once per press

    const el = resolveLocator(binding.locator, doc);
    if (!el) {
      this.deps.overlay.toast(`${comboLabel(binding.combo, this.mac)}: element not found on this page`);
      return;
    }
    clickElement(el);
  };
}
