import { comboFromEvent, comboLabel, detectMac, reservedReason, type Combo } from "../shared/keys";
import { buildLocator, labelFor, type Locator } from "../shared/locator";
import { labelList, matchBindings } from "../shared/match";
import {
  addBinding,
  bindingsForCombo,
  getBindings,
  newBindingId,
  StorageFullError,
  updateBindingTarget,
  type Binding,
} from "../shared/storage";
import { escapeHtml, type Overlay } from "./overlay";

type Stage = "idle" | "pick" | "capture" | "confirm" | "conflict" | "saving" | "error";

export interface PickDeps {
  hostname: string;
  overlay: Overlay;
  win?: Window;
  mac?: boolean;
}

export interface StartOptions {
  /** Re-pick: keep this binding's combo and only change its target. */
  rebind?: Binding;
}

const BLOCKED_POINTER_EVENTS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "auxclick"] as const;

/**
 * Pick mode → key capture → confirm → save. Owns every listener it adds and
 * removes them all when it ends (save, cancel or error).
 */
export class PickSession {
  stage: Stage = "idle";
  private target: Element | null = null;
  private locator: Locator | null = null;
  private label = "";
  private combo: Combo | null = null;
  private rebind: Binding | undefined;
  private readonly win: Window;
  private readonly mac: boolean;
  private onEnd: ((result: "saved" | "cancelled" | "error") => void) | undefined;

  constructor(private readonly deps: PickDeps) {
    this.win = deps.win ?? window;
    this.mac = deps.mac ?? detectMac();
  }

  get active(): boolean {
    return this.stage !== "idle";
  }

  /** Starts pick mode. Resolves when the session ends. */
  start(opts: StartOptions = {}): Promise<"saved" | "cancelled" | "error"> {
    if (this.active) throw new Error("Pick session already active");
    this.rebind = opts.rebind;
    this.stage = "pick";
    for (const type of BLOCKED_POINTER_EVENTS) this.win.addEventListener(type, this.onPointer, true);
    this.win.addEventListener("pointermove", this.onMove, true);
    this.win.addEventListener("mouseover", this.onMove, true);
    this.win.addEventListener("keydown", this.onKey, true);
    this.win.addEventListener("keyup", this.onKeyUp, true);
    const what = this.rebind
      ? `Re-pick the element for <kbd>${escapeHtml(comboLabel(this.rebind.combo, this.mac))}</kbd>: click it.`
      : "Hot Key Anything: click the element you want to bind.";
    this.deps.overlay.hint(`${what} <kbd>Esc</kbd> to cancel.`);
    return new Promise((resolve) => (this.onEnd = resolve));
  }

  cancel(): void {
    this.end("cancelled");
  }

  // -- event handlers --------------------------------------------------------

  private block(e: Event): void {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  private readonly onPointer = (e: Event): void => {
    if (this.deps.overlay.owns(e)) return; // let our own prompt buttons work
    this.block(e);
    if (e.type === "click" && this.stage === "pick") {
      const el = e.target instanceof Element ? e.target : null;
      if (el) void this.select(el);
    }
  };

  private readonly onMove = (e: Event): void => {
    if (this.stage !== "pick" || this.deps.overlay.owns(e)) return;
    const el = e.target instanceof Element ? e.target : null;
    if (el && el !== this.target) {
      this.target = el;
      this.deps.overlay.highlight(el);
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    if (this.stage !== "pick") this.block(e);
  };

  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.key === "Escape" || e.code === "Escape") {
      this.block(e);
      this.cancel();
      return;
    }
    if (this.stage === "pick") return; // other keys reach the page normally while pointing
    this.block(e); // during capture/confirm, keys belong to us
    if (e.repeat) return;
    if (this.stage === "confirm" && (e.code === "Enter" || e.code === "NumpadEnter")) {
      void this.save();
      return;
    }
    if (this.stage === "capture" || this.stage === "confirm" || this.stage === "conflict") {
      const combo = comboFromEvent(e);
      if (combo) void this.capture(combo);
    }
  };

  // -- steps -----------------------------------------------------------------

  private async select(el: Element): Promise<void> {
    this.target = el;
    this.locator = buildLocator(el);
    this.label = labelFor(this.locator);
    this.deps.overlay.highlight(el, this.label);
    this.deps.overlay.hint(null);
    if (this.rebind) {
      await this.saveRebind();
      return;
    }
    this.stage = "capture";
    this.promptCapture();
  }

  private promptCapture(error?: string): void {
    this.deps.overlay.prompt({
      title: `Press the key combination for “${escapeHtml(this.label)}”`,
      message: error ?? "For example <kbd>Alt</kbd>+<kbd>N</kbd>. Press <kbd>Esc</kbd> to cancel.",
      tone: error ? "error" : "info",
      buttons: [{ label: "Cancel", onClick: () => this.cancel() }],
    });
  }

  private async capture(combo: Combo): Promise<void> {
    const reason = reservedReason(combo, this.mac);
    if (reason) {
      this.stage = "capture";
      this.promptCapture(`${escapeHtml(reason)} Press another combination.`);
      return;
    }
    this.combo = combo;
    const label = escapeHtml(comboLabel(combo, this.mac));
    const existing = bindingsForCombo(await getBindings(this.deps.hostname), combo);
    if (!this.active) return;
    // Weak matches don't count: the element being bound would win over them.
    const confirmed = matchBindings(existing, this.win.document).filter((m) => m.confirmed);
    const onPage = [...new Set(confirmed.map((m) => m.binding))];
    if (onPage.length) {
      this.stage = "conflict";
      this.deps.overlay.prompt({
        title: `<kbd>${label}</kbd> is already in use on this page`,
        message: `It already clicks ${escapeHtml(labelList(onPage))} on this page. If you keep both, pressing it clicks the one closest to the cursor.`,
        tone: "error",
        buttons: [
          { label: "Choose another", onClick: () => this.backToCapture() },
          { label: "Keep both", onClick: () => void this.save() },
          { label: "Replace", primary: true, onClick: () => void this.save(onPage.map((b) => b.id)) },
        ],
      });
      return;
    }
    this.stage = "confirm";
    const elsewhere = existing.length ? `Also used for ${escapeHtml(labelList(existing))} elsewhere on this site. ` : "";
    this.deps.overlay.prompt({
      title: `Bind <kbd>${label}</kbd> to “${escapeHtml(this.label)}”?`,
      message: `${elsewhere}Press <kbd>Enter</kbd> to save, another combination to change it, or <kbd>Esc</kbd> to cancel.`,
      buttons: [
        { label: "Cancel", onClick: () => this.cancel() },
        { label: "Save", primary: true, onClick: () => void this.save() },
      ],
    });
  }

  private backToCapture(): void {
    this.stage = "capture";
    this.combo = null;
    this.promptCapture();
  }

  private async save(replaceIds: string[] = []): Promise<void> {
    if (!this.combo || !this.locator || this.stage === "saving") return;
    this.stage = "saving";
    const binding: Binding = {
      id: newBindingId(),
      combo: this.combo,
      locator: this.locator,
      label: this.label,
      createdAt: Date.now(),
    };
    try {
      await addBinding(this.deps.hostname, binding, { replaceIds });
      this.deps.overlay.toast(`Saved: ${comboLabel(binding.combo, this.mac)} → “${binding.label}”`);
      this.end("saved");
    } catch (err) {
      this.showError(err);
    }
  }

  private async saveRebind(): Promise<void> {
    const rebind = this.rebind!;
    this.stage = "saving";
    try {
      await updateBindingTarget(this.deps.hostname, rebind.id, this.locator!, this.label);
      this.deps.overlay.toast(`${comboLabel(rebind.combo, this.mac)} now clicks “${this.label}”`);
      this.end("saved");
    } catch (err) {
      this.showError(err);
    }
  }

  private showError(err: unknown): void {
    this.stage = "error";
    const message =
      err instanceof StorageFullError
        ? "Storage is full: the hotkey could not be saved. Delete some hotkeys and try again."
        : `The hotkey could not be saved: ${escapeHtml(err instanceof Error ? err.message : String(err))}`;
    this.deps.overlay.prompt({
      title: "Hotkey not saved",
      message,
      tone: "error",
      buttons: [{ label: "Close", primary: true, onClick: () => this.end("error") }],
    });
  }

  private end(result: "saved" | "cancelled" | "error"): void {
    if (!this.active) return;
    for (const type of BLOCKED_POINTER_EVENTS) this.win.removeEventListener(type, this.onPointer, true);
    this.win.removeEventListener("pointermove", this.onMove, true);
    this.win.removeEventListener("mouseover", this.onMove, true);
    this.win.removeEventListener("keydown", this.onKey, true);
    this.win.removeEventListener("keyup", this.onKeyUp, true);
    this.stage = "idle";
    this.target = null;
    this.locator = null;
    this.combo = null;
    this.rebind = undefined;
    this.deps.overlay.clearSession();
    const done = this.onEnd;
    this.onEnd = undefined;
    done?.(result);
  }
}
