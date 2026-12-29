import { comboFromEvent, comboLabel, detectMac, hasCommandModifier } from "../shared/keys";
import { labelList, matchBindings } from "../shared/match";
import { bindingsForCombo, getBindings, parseSiteItem, siteKey, type Binding } from "../shared/storage";
import { clickElement } from "./click";
import type { Overlay } from "./overlay";

/** Longer than a normal toast: the conflict alert has more to read. */
const CONFLICT_TOAST_MS = 5000;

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
 * Listens for bound key combinations and clicks the bound element. When a combo
 * is shared, the one whose element is on the page is clicked; if there are
 * several, none is clicked and the user is alerted.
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
    const bindings = bindingsForCombo(this.bindings, combo);
    if (!bindings.length) return;

    const doc = this.win.document;
    const focus = e.target instanceof Element && e.target !== doc.body ? e.target : deepActiveElement(doc);
    // composedPath()[0] reaches into open shadow roots (e.g. web-component text fields).
    const origin = (e.composedPath()[0] as Element | undefined) ?? focus;
    if ((isEditable(origin instanceof Element ? origin : null) || isEditable(focus)) && !hasCommandModifier(combo)) return;

    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.repeat) return; // held down: click once per press

    const matches = matchBindings(bindings, doc);
    const elements = new Set(matches.map((m) => m.el));
    const label = comboLabel(combo, this.mac);
    if (elements.size === 0) {
      this.deps.overlay.toast(`${label}: element not found on this page`);
      return;
    }
    if (elements.size > 1) {
      const names = labelList(matches.map((m) => m.binding));
      this.deps.overlay.toast(
        `${label}: conflict on this page between ${names}. Delete or re-pick one in the extension popup.`,
        CONFLICT_TOAST_MS,
      );
      return;
    }
    clickElement(matches[0].el);
  };
}
