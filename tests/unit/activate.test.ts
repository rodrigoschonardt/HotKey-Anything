import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Activator, isEditable } from "../../src/content/activate";
import { clickElement } from "../../src/content/click";
import { Overlay } from "../../src/content/overlay";
import { addBinding, deleteBinding, type Binding } from "../../src/shared/storage";
import { installFakeChrome } from "./helpers/fakeChrome";

const HOST = "example.com";
const flush = () => new Promise((r) => setTimeout(r, 0));
const combo = (code: string, mods: Partial<Record<"ctrl" | "alt" | "shift" | "meta", boolean>> = {}) => ({
  code,
  ctrl: false,
  alt: false,
  shift: false,
  meta: false,
  ...mods,
});
const bind = (id: string, c: ReturnType<typeof combo>, cssPath: string): Binding => ({
  id,
  combo: c,
  label: id,
  locator: { tag: cssPath.split(/[#.]/)[0] || "button", cssPath },
  createdAt: 1,
});

function press(target: EventTarget, code: string, init: KeyboardEventInit = {}) {
  const e = new KeyboardEvent("keydown", { code, key: code, bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
}

let overlay: Overlay;
let picking: boolean;
let activator: Activator;
let clicks: ReturnType<typeof vi.fn<() => void>>;

beforeEach(async () => {
  installFakeChrome();
  document.body.innerHTML = `
    <button id="next">Next</button>
    <input id="text" type="text" />
    <input id="check" type="checkbox" />
    <textarea id="area"></textarea>
    <div id="editor" contenteditable="true"><p id="para">hi</p></div>`;
  clicks = vi.fn<() => void>();
  document.getElementById("next")!.addEventListener("click", clicks);
  overlay = new Overlay(document);
  picking = false;
  activator = new Activator({ hostname: HOST, overlay, isPicking: () => picking, mac: false });
});
afterEach(() => {
  activator.stop();
  overlay.unmount();
});

async function startWith(...bindings: Binding[]) {
  for (const b of bindings) await addBinding(HOST, b);
  await activator.start();
}

describe("Activator", () => {
  it("does not register a keydown listener when the site has no bindings", async () => {
    await activator.start();
    expect(activator.isListening).toBe(false);
  });

  it("clicks the bound element and suppresses the key's default", async () => {
    await startWith(bind("n", combo("KeyN", { alt: true }), "#next"));
    const pageKey = vi.fn();
    document.addEventListener("keydown", pageKey);
    const e = press(document.body, "KeyN", { altKey: true, key: "˜" });
    expect(clicks).toHaveBeenCalledOnce();
    expect(e.defaultPrevented).toBe(true);
    expect(pageKey).not.toHaveBeenCalled();
    document.removeEventListener("keydown", pageKey);
  });

  it("lets unbound keys through untouched", async () => {
    await startWith(bind("n", combo("KeyN", { alt: true }), "#next"));
    const e = press(document.body, "KeyM", { altKey: true });
    expect(e.defaultPrevented).toBe(false);
    expect(clicks).not.toHaveBeenCalled();
  });

  it("starts firing when a binding is added while the page is open, stops when deleted", async () => {
    await activator.start();
    await addBinding(HOST, bind("n", combo("KeyN", { alt: true }), "#next"));
    expect(activator.isListening).toBe(true);
    press(document.body, "KeyN", { altKey: true });
    expect(clicks).toHaveBeenCalledOnce();

    await deleteBinding(HOST, "n");
    expect(activator.isListening).toBe(false);
    press(document.body, "KeyN", { altKey: true });
    expect(clicks).toHaveBeenCalledOnce();
  });

  it("ignores changes for other sites", async () => {
    await activator.start();
    await addBinding("other.org", bind("n", combo("KeyN", { alt: true }), "#next"));
    expect(activator.isListening).toBe(false);
  });

  describe("ignore rules", () => {
    beforeEach(async () => {
      await startWith(bind("g", combo("KeyG"), "#next"), bind("a", combo("KeyN", { alt: true }), "#next"));
    });

    it.each(["text", "area", "para"])("plain key while typing in #%s is not a hotkey", (id) => {
      const el = document.getElementById(id)!;
      el.focus();
      const e = press(el, "KeyG", { key: "g" });
      expect(clicks).not.toHaveBeenCalled();
      expect(e.defaultPrevented).toBe(false);
    });

    it("plain key on a checkbox still fires", () => {
      press(document.getElementById("check")!, "KeyG");
      expect(clicks).toHaveBeenCalledOnce();
    });

    it("Alt combination inside a text field fires", () => {
      const el = document.getElementById("text")!;
      el.focus();
      press(el, "KeyN", { altKey: true });
      expect(clicks).toHaveBeenCalledOnce();
    });

    it("Alt combination inside contenteditable fires", () => {
      press(document.getElementById("para")!, "KeyN", { altKey: true });
      expect(clicks).toHaveBeenCalledOnce();
    });

    it("auto-repeat clicks only once but still suppresses the key", () => {
      press(document.body, "KeyG");
      const repeat = press(document.body, "KeyG", { repeat: true });
      press(document.body, "KeyG", { repeat: true });
      expect(clicks).toHaveBeenCalledOnce();
      expect(repeat.defaultPrevented).toBe(true);
    });

    it("does nothing while pick mode is active", () => {
      picking = true;
      const e = press(document.body, "KeyG");
      expect(clicks).not.toHaveBeenCalled();
      expect(e.defaultPrevented).toBe(false);
    });
  });

  it("shows a not-found toast and clicks nothing when the element is missing", async () => {
    await startWith(bind("n", combo("KeyN", { alt: true }), "#gone"));
    press(document.body, "KeyN", { altKey: true });
    expect(clicks).not.toHaveBeenCalled();
    expect(overlay.text()).toBe("Alt+N: element not found on this page");
  });

  describe("shared combination", () => {
    const altN = combo("KeyN", { alt: true });
    const pressAltN = () => press(document.body, "KeyN", { altKey: true });
    let likeClicks: ReturnType<typeof vi.fn<() => void>>;

    const addLike = () => {
      document.body.insertAdjacentHTML("beforeend", `<button id="like">Like</button>`);
      likeClicks = vi.fn<() => void>();
      document.getElementById("like")!.addEventListener("click", likeClicks);
    };

    it("clicks the only bound element on the page, whatever the binding order", async () => {
      await startWith(bind("gone", altN, "#gone"), bind("next", altN, "#next"));
      pressAltN();
      expect(clicks).toHaveBeenCalledOnce();
      expect(overlay.text()).toBe("");
    });

    it("clicks nothing and alerts when two bound elements are on the page", async () => {
      addLike();
      await startWith(bind("Next", altN, "#next"), bind("Like", altN, "#like"));
      const pageKey = vi.fn();
      document.addEventListener("keydown", pageKey);
      const e = pressAltN();
      document.removeEventListener("keydown", pageKey);
      expect(clicks).not.toHaveBeenCalled();
      expect(likeClicks).not.toHaveBeenCalled();
      expect(overlay.text()).toContain("Alt+N: conflict on this page between “Next” and “Like”");
      expect(e.defaultPrevented).toBe(true);
      expect(pageKey).not.toHaveBeenCalled();
    });

    it("clicks once when both bindings lead to the same element", async () => {
      await startWith(bind("one", altN, "#next"), bind("two", altN, "button#next"));
      pressAltN();
      expect(clicks).toHaveBeenCalledOnce();
      expect(overlay.text()).toBe("");
    });

    it("ignores an unrelated element in another binding's position", async () => {
      addLike();
      const other = bind("Old", altN, "#like");
      other.locator.text = "Old";
      await startWith(other, bind("next", altN, "#next"));
      pressAltN();
      expect(clicks).toHaveBeenCalledOnce();
      expect(likeClicks).not.toHaveBeenCalled();
      expect(overlay.text()).toBe("");
    });

    it("shows a single not-found notice when neither element is on the page", async () => {
      await startWith(bind("x", altN, "#gone"), bind("y", altN, "#gone-too"));
      pressAltN();
      expect(overlay.text()).toBe("Alt+N: element not found on this page");
    });

    it("works again once one of the conflicting bindings is deleted", async () => {
      addLike();
      await startWith(bind("Next", altN, "#next"), bind("Like", altN, "#like"));
      await deleteBinding(HOST, "Like");
      pressAltN();
      expect(clicks).toHaveBeenCalledOnce();
      expect(overlay.text()).toBe("");
    });

    it("does not alert while typing a plain key", async () => {
      addLike();
      await startWith(bind("Next", combo("KeyG"), "#next"), bind("Like", combo("KeyG"), "#like"));
      const field = document.getElementById("text")!;
      field.focus();
      const e = press(field, "KeyG", { key: "g" });
      expect(e.defaultPrevented).toBe(false);
      expect(overlay.text()).toBe("");
    });
  });
});

describe("isEditable", () => {
  it("classifies elements", () => {
    const $ = (id: string) => document.getElementById(id);
    expect(isEditable($("text"))).toBe(true);
    expect(isEditable($("area"))).toBe(true);
    expect(isEditable($("para"))).toBe(true);
    expect(isEditable($("check"))).toBe(false);
    expect(isEditable($("next"))).toBe(false);
    expect(isEditable(null)).toBe(false);
  });
});

describe("clickElement", () => {
  it("fires exactly one click on a native button", () => {
    clickElement(document.getElementById("next")!);
    expect(clicks).toHaveBeenCalledOnce();
  });

  it("uses native click() for links so built-in navigation runs once", () => {
    document.body.innerHTML = `<a id="l" href="#target">go</a>`;
    const link = document.getElementById("l")!;
    const native = vi.spyOn(link, "click");
    const md = vi.fn();
    link.addEventListener("mousedown", md);
    clickElement(link);
    expect(native).toHaveBeenCalledOnce();
    expect(md).not.toHaveBeenCalled();
  });

  it("dispatches mousedown/pointerdown for non-native elements (e.g. custom menus)", async () => {
    document.body.innerHTML = `<div id="menu" tabindex="0">Menu</div>`;
    const el = document.getElementById("menu")!;
    const seen: string[] = [];
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) el.addEventListener(t, () => seen.push(t));
    clickElement(el);
    await flush();
    expect(seen).toEqual(["pointerdown", "mousedown", "pointerup", "mouseup", "click"]);
    expect(document.activeElement).toBe(el);
  });
});
