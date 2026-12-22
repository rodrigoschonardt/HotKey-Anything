/**
 * Key combinations are matched on the physical key (`KeyboardEvent.code`) plus
 * modifier flags. `key` is avoided because it changes with Shift, keyboard
 * layout, and macOS Option (Alt+N produces "˜").
 */
export interface Combo {
  code: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

type KeyLike = Pick<KeyboardEvent, "code" | "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">;

const MODIFIER_CODES = new Set([
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "OSLeft",
  "OSRight",
  "CapsLock",
  "Fn",
  "FnLock",
]);

const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "OS", "CapsLock", "Fn", "FnLock"]);

/** Builds a combo from a key event, or returns null for modifier-only presses. */
export function comboFromEvent(e: KeyLike): Combo | null {
  if (!e.code || MODIFIER_CODES.has(e.code) || MODIFIER_KEYS.has(e.key)) return null;
  return { code: e.code, ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey };
}

export function comboEquals(a: Combo, b: Combo): boolean {
  return a.code === b.code && a.ctrl === b.ctrl && a.alt === b.alt && a.shift === b.shift && a.meta === b.meta;
}

/** True when the combo holds Ctrl, Alt or Meta (Shift alone does not count). */
export function hasCommandModifier(c: Combo): boolean {
  return c.ctrl || c.alt || c.meta;
}

export function detectMac(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform ?? navigator.platform ?? "";
  return /mac/i.test(platform);
}

const CODE_NAMES: Record<string, string> = {
  Space: "Space",
  Enter: "Enter",
  NumpadEnter: "Enter",
  Escape: "Esc",
  Tab: "Tab",
  Backspace: "Backspace",
  Delete: "Delete",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  PageUp: "PageUp",
  PageDown: "PageDown",
  Home: "Home",
  End: "End",
  Insert: "Insert",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Backquote: "`",
  Comma: ",",
  Period: ".",
  Slash: "/",
  IntlBackslash: "\\",
};

/** Human-readable name of a physical key: KeyN -> N, Digit1 -> 1, Numpad5 -> Num 5. */
export function codeLabel(code: string): string {
  if (code in CODE_NAMES) return CODE_NAMES[code];
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1];
  m = /^Digit(\d)$/.exec(code);
  if (m) return m[1];
  m = /^Numpad(.+)$/.exec(code);
  if (m) return `Num ${m[1]}`;
  return code;
}

/** Display label, e.g. "Alt+N" or "⌥N" on macOS. */
export function comboLabel(c: Combo, mac: boolean = detectMac()): string {
  const key = codeLabel(c.code);
  if (mac) {
    return `${c.ctrl ? "⌃" : ""}${c.alt ? "⌥" : ""}${c.shift ? "⇧" : ""}${c.meta ? "⌘" : ""}${key}`;
  }
  const parts: string[] = [];
  if (c.ctrl) parts.push("Ctrl");
  if (c.alt) parts.push("Alt");
  if (c.shift) parts.push("Shift");
  if (c.meta) parts.push("Win");
  parts.push(key);
  return parts.join("+");
}

/** Keys the extension itself needs (cancel, focus navigation, form submit). */
const ALWAYS_RESERVED_CODES = new Set(["Escape", "Tab", "Enter", "NumpadEnter"]);

/** With the platform's primary modifier (Ctrl, or Cmd on macOS): browser-reserved, never sent to pages. */
const PRIMARY_RESERVED = new Set(["KeyT", "KeyW", "KeyN", "KeyQ"]);
const PRIMARY_SHIFT_RESERVED = new Set(["KeyT", "KeyW", "KeyN"]);

/**
 * Returns why a combo cannot be bound, or null if it is allowed.
 */
export function reservedReason(c: Combo, mac: boolean = detectMac()): string | null {
  if (ALWAYS_RESERVED_CODES.has(c.code)) {
    return `${codeLabel(c.code)} is used by Hot Key Anything and the browser and cannot be bound.`;
  }
  const primary = mac ? c.meta : c.ctrl;
  const other = mac ? c.ctrl : c.meta;
  if (primary && !c.alt && !other) {
    const set = c.shift ? PRIMARY_SHIFT_RESERVED : PRIMARY_RESERVED;
    if (set.has(c.code)) {
      return `${comboLabel(c, mac)} is reserved by Chrome and never reaches web pages.`;
    }
  }
  if (c.ctrl && (c.code === "PageUp" || c.code === "PageDown")) {
    return `${comboLabel(c, mac)} is reserved by Chrome for switching tabs.`;
  }
  return null;
}
