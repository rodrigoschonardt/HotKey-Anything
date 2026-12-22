import { describe, expect, it } from "vitest";
import { comboEquals, comboFromEvent, comboLabel, hasCommandModifier, reservedReason, type Combo } from "../../src/shared/keys";

function ev(init: Partial<KeyboardEventInit> & { code: string; key: string }) {
  return new KeyboardEvent("keydown", init);
}

const c = (code: string, mods: Partial<Omit<Combo, "code">> = {}): Combo => ({
  code,
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
  ...mods,
});

describe("comboFromEvent", () => {
  it("uses the physical code, so macOS Alt+N (key '˜') becomes KeyN + alt", () => {
    expect(comboFromEvent(ev({ code: "KeyN", key: "˜", altKey: true }))).toEqual(c("KeyN", { alt: true }));
  });

  it("keeps Shift as a modifier and ignores the shifted character", () => {
    expect(comboFromEvent(ev({ code: "KeyJ", key: "J", shiftKey: true }))).toEqual(c("KeyJ", { shift: true }));
  });

  it("returns null for modifier-only presses", () => {
    expect(comboFromEvent(ev({ code: "ShiftLeft", key: "Shift", shiftKey: true }))).toBeNull();
    expect(comboFromEvent(ev({ code: "MetaRight", key: "Meta", metaKey: true }))).toBeNull();
    expect(comboFromEvent(ev({ code: "AltLeft", key: "Alt", altKey: true }))).toBeNull();
  });

  it("returns null when the event has no code", () => {
    expect(comboFromEvent(ev({ code: "", key: "Unidentified" }))).toBeNull();
  });
});

describe("comboEquals / hasCommandModifier", () => {
  it("compares every field", () => {
    expect(comboEquals(c("KeyN", { alt: true }), c("KeyN", { alt: true }))).toBe(true);
    expect(comboEquals(c("KeyN", { alt: true }), c("KeyN", { alt: true, shift: true }))).toBe(false);
    expect(comboEquals(c("KeyN"), c("KeyM"))).toBe(false);
  });

  it("treats Ctrl/Alt/Meta as command modifiers but not Shift", () => {
    expect(hasCommandModifier(c("KeyG", { shift: true }))).toBe(false);
    expect(hasCommandModifier(c("KeyG", { alt: true }))).toBe(true);
    expect(hasCommandModifier(c("KeyG", { meta: true }))).toBe(true);
  });
});

describe("comboLabel", () => {
  it("formats for Windows/Linux", () => {
    expect(comboLabel(c("KeyN", { alt: true }), false)).toBe("Alt+N");
    expect(comboLabel(c("Digit1", { ctrl: true, shift: true }), false)).toBe("Ctrl+Shift+1");
    expect(comboLabel(c("KeyG"), false)).toBe("G");
  });

  it("formats for macOS with symbols", () => {
    expect(comboLabel(c("KeyN", { alt: true }), true)).toBe("⌥N");
    expect(comboLabel(c("KeyK", { meta: true, shift: true }), true)).toBe("⇧⌘K");
  });
});

describe("reservedReason", () => {
  it("rejects Escape, Tab and Enter with or without modifiers", () => {
    expect(reservedReason(c("Escape"), false)).not.toBeNull();
    expect(reservedReason(c("Tab", { shift: true }), false)).not.toBeNull();
    expect(reservedReason(c("Enter", { alt: true }), false)).not.toBeNull();
  });

  it("rejects browser-reserved Ctrl combos on Windows/Linux", () => {
    for (const code of ["KeyT", "KeyW", "KeyN", "KeyQ"]) {
      expect(reservedReason(c(code, { ctrl: true }), false)).toMatch(/reserved/);
    }
    expect(reservedReason(c("KeyN", { ctrl: true, shift: true }), false)).toMatch(/reserved/);
    expect(reservedReason(c("KeyT", { ctrl: true, shift: true }), false)).toMatch(/reserved/);
    expect(reservedReason(c("PageDown", { ctrl: true }), false)).toMatch(/reserved/);
  });

  it("rejects the Cmd equivalents on macOS but allows Ctrl+W there", () => {
    expect(reservedReason(c("KeyW", { meta: true }), true)).toMatch(/reserved/);
    expect(reservedReason(c("KeyN", { meta: true, shift: true }), true)).toMatch(/reserved/);
    expect(reservedReason(c("KeyW", { ctrl: true }), true)).toBeNull();
  });

  it("allows ordinary combos", () => {
    expect(reservedReason(c("KeyN", { alt: true }), false)).toBeNull();
    expect(reservedReason(c("KeyJ", { shift: true }), false)).toBeNull();
    expect(reservedReason(c("KeyG"), true)).toBeNull();
    expect(reservedReason(c("KeyW", { ctrl: true, alt: true }), false)).toBeNull();
  });
});
