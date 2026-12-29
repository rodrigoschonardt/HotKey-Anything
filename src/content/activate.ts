import { comboFromEvent, comboLabel, detectMac, hasCommandModifier } from "../shared/keys";
import { labelList, matchBindings } from "../shared/match";
import { bindingsForCombo, getBindings, parseSiteItem, siteKey, type Binding } from "../shared/storage";
import { clickElement } from "./click";
import { closestTo, cursorElement, type Point } from "./closest";
import { deepActiveElement, isEditable } from "./editable";
import type { Overlay } from "./overlay";

/** Longer than a normal toast: these alerts have more to read. */
const ALERT_TOAST_MS = 5000;

export interface ActivatorDeps {
  hostname: string;
  overlay: Overlay;
  /** True while pick mode / key capture runs: bindings must not fire. */
  isPicking: () => boolean;
  win?: Window;
  mac?: boolean;
}

/**
 * Listens for bound key combinations and clicks the bound element. When several
 * elements qualify (copies in repeated components, or a shared combo), the one
 * closest to the cursor is clicked, else the picked one, else the user is alerted.
 * Listeners are registered only while the site has bindings.
 */
export class Activator {
  bindings: Binding[] = [];
  private listening = false;
  private pointer: Point | null = null;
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
      this.win.addEventListener("pointermove", this.onPointerMove, { capture: true, passive: true });
      this.win.document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
      this.listening = true;
    } else if (!bindings.length && this.listening) {
      this.win.removeEventListener("keydown", this.onKeyDown, true);
      this.win.removeEventListener("pointermove", this.onPointerMove, { capture: true });
      this.win.document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
      this.pointer = null;
      this.listening = false;
    }
  }

  private readonly onStorageChanged = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
    if (areaName !== "sync" || !(this.key in changes)) return;
    this.setBindings(parseSiteItem(changes[this.key].newValue));
  };

  // Only the position is kept; what is under it is looked up on a key press, so scrolling is accounted for.
  private readonly onPointerMove = (e: PointerEvent): void => {
    this.pointer = { x: e.clientX, y: e.clientY };
  };

  private readonly onPointerLeave = (): void => {
    this.pointer = null;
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
    const elements = [...new Set(matches.map((m) => m.el))];
    const label = comboLabel(combo, this.mac);
    if (elements.length === 0) {
      this.deps.overlay.toast(`${label}: element not found on this page`);
      return;
    }

    const closest = elements.length === 1 ? elements[0] : closestTo(cursorElement(doc, this.pointer), elements);
    if (closest) {
      clickElement(closest);
      return;
    }

    // The cursor doesn't settle it: use the picked element, if there is just one.
    const exact = matches.filter((m) => m.exact);
    const picked = new Set(exact.map((m) => m.el));
    if (picked.size === 1) {
      clickElement(exact[0].el);
    } else if (picked.size > 1) {
      const names = labelList(exact.map((m) => m.binding));
      this.deps.overlay.toast(
        `${label}: conflict on this page between ${names}. Move the cursor closer to the one you want, or delete or re-pick one in the extension popup.`,
        ALERT_TOAST_MS,
      );
    } else {
      this.deps.overlay.toast(`${label}: several matches on this page. Move the cursor closer to the one you want.`, ALERT_TOAST_MS);
    }
  };
}
