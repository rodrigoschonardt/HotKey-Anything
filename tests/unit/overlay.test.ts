import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOST_TAG, Overlay } from "../../src/content/overlay";

let overlay: Overlay;
beforeEach(() => {
  document.body.innerHTML = `<style>button { color: rgb(1, 2, 3); }</style><button id="t" class="a">Go</button>`;
  overlay = new Overlay(document);
});
afterEach(() => {
  overlay.unmount();
  vi.useRealTimers();
});

describe("Overlay", () => {
  it("does not change the target element's layout, attributes or styles", () => {
    const target = document.getElementById("t")!;
    const styleBefore = { ...getComputedStyle(target) };
    const attrsBefore = target.outerHTML;
    const bodyChildrenBefore = document.body.children.length;

    overlay.highlight(target, "Go");
    overlay.hint("Click an element");
    overlay.prompt({ title: "Press a key", buttons: [{ label: "Cancel", onClick: () => {} }] });
    overlay.toast("hello");

    expect(target.outerHTML).toBe(attrsBefore);
    expect({ ...getComputedStyle(target) }).toEqual(styleBefore);
    expect(document.body.children.length).toBe(bodyChildrenBefore);
  });

  it("mounts a host on <html> with a closed shadow root", () => {
    overlay.mount();
    const host = document.documentElement.querySelector(HOST_TAG) as HTMLElement;
    expect(host).not.toBeNull();
    expect(host.parentElement).toBe(document.documentElement);
    expect(host.shadowRoot).toBeNull(); // closed
    expect(host.style.pointerEvents).toBe("none");
  });

  it("renders prompt text and buttons and reports ownership of its events", () => {
    const onClick = vi.fn();
    overlay.prompt({ title: "Bind <kbd>Alt+N</kbd>?", buttons: [{ label: "Save", onClick, primary: true }] });
    expect(overlay.text()).toContain("Bind Alt+N?");
    const [btn] = overlay.buttons();
    let owned = false;
    window.addEventListener("click", (e) => (owned = overlay.owns(e)), { capture: true, once: true });
    btn.click();
    expect(onClick).toHaveBeenCalledOnce();
    expect(owned).toBe(true);
  });

  it("clearSession keeps toasts and unmounts after they expire", () => {
    vi.useFakeTimers();
    overlay.hint("x");
    overlay.toast("Saved", 1000);
    overlay.clearSession();
    expect(overlay.mounted).toBe(true);
    expect(overlay.text()).toBe("Saved");
    vi.advanceTimersByTime(1001);
    expect(overlay.mounted).toBe(false);
  });

  it("clearSession unmounts immediately when nothing is left", () => {
    overlay.highlight(document.getElementById("t"));
    overlay.clearSession();
    expect(document.querySelector(HOST_TAG)).toBeNull();
  });
});
