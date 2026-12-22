/**
 * All on-page UI (highlight box, hint bar, prompt panel, toasts) lives in a
 * single fixed host element with a closed shadow root, so page CSS cannot
 * reach it and it never touches the page's own elements or layout.
 */
export const HOST_TAG = "hotkey-anything-ui";

export interface PromptButton {
  label: string;
  onClick: () => void;
  primary?: boolean;
}

export interface PromptOptions {
  title: string;
  message?: string;
  tone?: "info" | "error";
  buttons?: PromptButton[];
}

const STYLES = `
:host { all: initial; }
.layer { position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;
  font: 13px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #111; }
.highlight { position: fixed; box-sizing: border-box; border: 2px solid #2563eb; border-radius: 3px;
  background: rgba(37, 99, 235, 0.12); transition: all 40ms linear; display: none; }
.highlight[data-flash] { border-color: #16a34a; background: rgba(22, 163, 74, 0.15); }
.tag { position: absolute; left: -2px; top: -22px; padding: 1px 6px; border-radius: 3px; background: #2563eb;
  color: #fff; font-size: 11px; white-space: nowrap; max-width: 320px; overflow: hidden; text-overflow: ellipsis; }
.highlight[data-flash] .tag { background: #16a34a; }
.hint, .prompt { position: fixed; left: 50%; transform: translateX(-50%); background: #fff; border-radius: 8px;
  box-shadow: 0 6px 24px rgba(0,0,0,.22), 0 0 0 1px rgba(0,0,0,.08); }
.hint { top: 12px; padding: 8px 14px; display: none; }
.prompt { bottom: 24px; padding: 14px 16px; min-width: 280px; max-width: 440px; display: none; pointer-events: auto; }
.prompt[data-tone="error"] { box-shadow: 0 6px 24px rgba(0,0,0,.22), 0 0 0 2px #dc2626; }
.prompt h2 { margin: 0 0 4px; font-size: 14px; font-weight: 600; }
.prompt p { margin: 0; color: #444; }
.prompt .buttons { margin-top: 10px; display: flex; gap: 8px; justify-content: flex-end; }
.prompt button { font: inherit; padding: 5px 12px; border-radius: 6px; border: 1px solid #ccc; background: #f6f6f6; cursor: pointer; }
.prompt button.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
kbd { font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; padding: 1px 6px; border-radius: 4px;
  border: 1px solid #bbb; background: #f3f3f3; }
.toasts { position: fixed; right: 16px; bottom: 16px; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; }
.toast { background: #111; color: #fff; padding: 8px 12px; border-radius: 6px; box-shadow: 0 4px 16px rgba(0,0,0,.25);
  max-width: 360px; }
`;

export class Overlay {
  private host: HTMLElement | null = null;
  /** Kept on the instance (content scripts run in an isolated world, so pages cannot reach it). */
  shadow: ShadowRoot | null = null;
  private highlightEl!: HTMLElement;
  private tagEl!: HTMLElement;
  private hintEl!: HTMLElement;
  private promptEl!: HTMLElement;
  private toastsEl!: HTMLElement;
  private highlightTarget: Element | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly reposition = () => this.positionHighlight();

  constructor(private readonly doc: Document = document) {}

  get mounted(): boolean {
    return !!this.host?.isConnected;
  }

  /** True when the event came from inside the overlay (e.g. a prompt button). */
  owns(event: Event): boolean {
    return !!this.host && event.composedPath().includes(this.host);
  }

  mount(): void {
    if (this.mounted) return;
    const host = this.doc.createElement(HOST_TAG);
    host.style.cssText = "all: initial; position: fixed; inset: 0; pointer-events: none; z-index: 2147483647;";
    const shadow = host.attachShadow({ mode: "closed" });
    shadow.innerHTML = `<style>${STYLES}</style>
      <div class="layer">
        <div class="highlight"><span class="tag"></span></div>
        <div class="hint" role="status"></div>
        <div class="prompt" role="dialog" aria-live="polite"></div>
        <div class="toasts" aria-live="polite"></div>
      </div>`;
    this.highlightEl = shadow.querySelector(".highlight")!;
    this.tagEl = shadow.querySelector(".tag")!;
    this.hintEl = shadow.querySelector(".hint")!;
    this.promptEl = shadow.querySelector(".prompt")!;
    this.toastsEl = shadow.querySelector(".toasts")!;
    // Attach to <html>, not <body>, so body's children and layout are untouched.
    this.doc.documentElement.appendChild(host);
    this.host = host;
    this.shadow = shadow;
    const win = this.doc.defaultView;
    win?.addEventListener("scroll", this.reposition, { capture: true, passive: true });
    win?.addEventListener("resize", this.reposition, { passive: true });
  }

  unmount(): void {
    const win = this.doc.defaultView;
    win?.removeEventListener("scroll", this.reposition, { capture: true });
    win?.removeEventListener("resize", this.reposition);
    clearTimeout(this.flashTimer);
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.highlightTarget = null;
  }

  /** Removes everything except toasts; unmounts once no toasts remain. */
  clearSession(): void {
    if (!this.mounted) return;
    this.highlight(null);
    this.hint(null);
    this.prompt(null);
    this.unmountIfIdle();
  }

  private unmountIfIdle(): void {
    if (this.mounted && !this.highlightTarget && this.toastsEl.childElementCount === 0 &&
        this.promptEl.style.display !== "block" && this.hintEl.style.display !== "block") {
      this.unmount();
    }
  }

  highlight(el: Element | null, label?: string): void {
    if (el) this.mount();
    if (!this.mounted) return;
    clearTimeout(this.flashTimer);
    this.highlightEl.removeAttribute("data-flash");
    this.highlightTarget = el;
    this.tagEl.textContent = label ?? (el ? describe(el) : "");
    this.positionHighlight();
  }

  /** Briefly highlights an element (used by the popup's "Show"). */
  flash(el: Element, label: string, ms = 1600): void {
    this.highlight(el, label);
    this.highlightEl.setAttribute("data-flash", "");
    this.flashTimer = setTimeout(() => {
      this.highlight(null);
      this.unmountIfIdle();
    }, ms);
  }

  private positionHighlight(): void {
    if (!this.mounted) return;
    const el = this.highlightTarget;
    if (!el || !el.isConnected) {
      this.highlightEl.style.display = "none";
      return;
    }
    const r = el.getBoundingClientRect();
    Object.assign(this.highlightEl.style, {
      display: "block",
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    });
    this.tagEl.style.top = r.top < 24 ? `${r.height + 2}px` : "-22px";
  }

  hint(html: string | null): void {
    if (html) this.mount();
    if (!this.mounted) return;
    this.hintEl.innerHTML = html ?? "";
    this.hintEl.style.display = html ? "block" : "none";
  }

  prompt(opts: PromptOptions | null): void {
    if (opts) this.mount();
    if (!this.mounted) return;
    const p = this.promptEl;
    p.replaceChildren();
    if (!opts) {
      p.style.display = "none";
      return;
    }
    p.dataset.tone = opts.tone ?? "info";
    const h = this.doc.createElement("h2");
    h.innerHTML = opts.title;
    p.appendChild(h);
    if (opts.message) {
      const m = this.doc.createElement("p");
      m.innerHTML = opts.message;
      p.appendChild(m);
    }
    if (opts.buttons?.length) {
      const row = this.doc.createElement("div");
      row.className = "buttons";
      for (const b of opts.buttons) {
        const btn = this.doc.createElement("button");
        btn.type = "button";
        btn.textContent = b.label;
        if (b.primary) btn.className = "primary";
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          b.onClick();
        });
        row.appendChild(btn);
      }
      p.appendChild(row);
    }
    p.style.display = "block";
  }

  toast(text: string, ms = 2500): void {
    this.mount();
    const t = this.doc.createElement("div");
    t.className = "toast";
    t.setAttribute("role", "status");
    t.textContent = text;
    this.toastsEl.appendChild(t);
    setTimeout(() => {
      t.remove();
      this.unmountIfIdle();
    }, ms);
  }

  /** Visible text of the overlay, for tests and debugging. */
  text(): string {
    return this.shadow?.querySelector(".layer")?.textContent?.replace(/\s+/g, " ").trim() ?? "";
  }

  /** Buttons currently shown in the prompt. */
  buttons(): HTMLButtonElement[] {
    return this.shadow ? Array.from(this.shadow.querySelectorAll<HTMLButtonElement>(".prompt button")) : [];
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function describe(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : "";
  const cls = el.classList.length ? `.${Array.from(el.classList).slice(0, 2).join(".")}` : "";
  return `${tag}${id}${cls}`;
}
