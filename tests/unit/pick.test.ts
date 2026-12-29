import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { Overlay } from "../../src/content/overlay";
import { PickSession } from "../../src/content/pick";
import { addBinding, getBindings, type Binding } from "../../src/shared/storage";
import { installFakeChrome, type FakeChrome } from "./helpers/fakeChrome";

const HOST = "example.com";
const altN = { code: "KeyN", ctrl: false, alt: true, shift: false, meta: false };

let fake: FakeChrome;
let overlay: Overlay;
let session: PickSession;
let pageClick: Mock<(e: Event) => void>;

const flush = () => new Promise((r) => setTimeout(r, 0));
const key = (code: string, init: KeyboardEventInit = {}) =>
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { code, key: init.key ?? code, bubbles: true, cancelable: true, ...init }));
const button = (label: string) => {
  const b = overlay.buttons().find((x) => x.textContent === label);
  if (!b) throw new Error(`no button ${label}; have ${overlay.buttons().map((x) => x.textContent)}`);
  return b;
};

beforeEach(() => {
  fake = installFakeChrome();
  document.body.innerHTML = `<button id="next">Next</button><a href="#" id="other">Other</a>`;
  pageClick = vi.fn<(e: Event) => void>();
  document.getElementById("next")!.addEventListener("click", pageClick);
  overlay = new Overlay(document);
  session = new PickSession({ hostname: HOST, overlay, mac: false });
});
afterEach(() => {
  session.cancel();
  overlay.unmount();
});

async function pickNext() {
  const done = session.start();
  document.getElementById("next")!.click();
  await flush();
  return done;
}

describe("pick mode", () => {
  it("shows a hint and highlights the element under the pointer", () => {
    void session.start();
    expect(overlay.text()).toContain("click the element");
    document.getElementById("other")!.dispatchEvent(new MouseEvent("mouseover", { bubbles: true }));
    expect(overlay.text()).toContain("a#other");
  });

  it("selects the clicked element without the page receiving the click", async () => {
    void pickNext();
    await flush();
    expect(pageClick).not.toHaveBeenCalled();
    expect(session.stage).toBe("capture");
    expect(overlay.text()).toContain("Press the key combination for “Next”");
  });

  it("blocks mousedown/pointerdown too", () => {
    const md = vi.fn();
    document.getElementById("next")!.addEventListener("mousedown", md);
    void session.start();
    document.getElementById("next")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    expect(md).not.toHaveBeenCalled();
  });

  it("Escape cancels, removes UI and all listeners", async () => {
    const done = session.start();
    key("Escape", { key: "Escape" });
    await expect(done).resolves.toBe("cancelled");
    expect(overlay.mounted).toBe(false);
    document.getElementById("next")!.click();
    expect(pageClick).toHaveBeenCalledOnce(); // page clicks flow again
    expect(await getBindings(HOST)).toEqual([]);
  });

  it("lets ordinary keys reach the page while pointing", () => {
    const pageKey = vi.fn();
    document.addEventListener("keydown", pageKey);
    void session.start();
    key("KeyJ", { key: "j" });
    expect(pageKey).toHaveBeenCalledOnce();
    document.removeEventListener("keydown", pageKey);
  });
});

describe("key capture", () => {
  it("captures a combo, shows it, and saves on Enter", async () => {
    const done = pickNext();
    await flush();
    key("KeyN", { key: "˜", altKey: true });
    await flush();
    expect(session.stage).toBe("confirm");
    expect(overlay.text()).toContain("Bind Alt+N to “Next”?");
    key("Enter", { key: "Enter" });
    await expect(done).resolves.toBe("saved");
    const [b] = await getBindings(HOST);
    expect(b.combo).toEqual(altN);
    expect(b.label).toBe("Next");
    expect(b.locator.id).toBe("next");
    expect(overlay.text()).toContain("Saved: Alt+N → “Next”");
  });

  it("saves via the Save button", async () => {
    const done = pickNext();
    await flush();
    key("KeyN", { altKey: true });
    await flush();
    button("Save").click();
    await expect(done).resolves.toBe("saved");
    expect(await getBindings(HOST)).toHaveLength(1);
  });

  it("ignores modifier-only presses and keeps waiting", async () => {
    void pickNext();
    await flush();
    key("ShiftLeft", { key: "Shift", shiftKey: true });
    await flush();
    expect(session.stage).toBe("capture");
  });

  it("does not let captured keys reach the page", async () => {
    const pageKey = vi.fn();
    document.addEventListener("keydown", pageKey);
    void pickNext();
    await flush();
    key("KeyN", { altKey: true });
    expect(pageKey).not.toHaveBeenCalled();
    document.removeEventListener("keydown", pageKey);
  });

  it("rejects reserved combos with a message and keeps capturing", async () => {
    void pickNext();
    await flush();
    key("KeyW", { key: "w", ctrlKey: true });
    await flush();
    expect(session.stage).toBe("capture");
    expect(overlay.text()).toMatch(/Ctrl\+W is reserved by Chrome/);
    expect(await getBindings(HOST)).toEqual([]);
  });

  describe("combination already used on the site", () => {
    const existing = (id: string, label: string, cssPath: string): Binding => ({
      id,
      combo: altN,
      label,
      locator: { tag: "a", cssPath },
      createdAt: 1,
    });
    const ids = async () => (await getBindings(HOST)).map((b) => b.id);

    async function captureAltN() {
      key("KeyN", { altKey: true });
      await flush();
      await flush();
    }

    it("notes a use elsewhere on the site and saves alongside it", async () => {
      await addBinding(HOST, existing("far", "Far <b>", "#gone"));
      const done = pickNext();
      await flush();
      await captureAltN();
      expect(session.stage).toBe("confirm");
      expect(overlay.text()).toContain("Also used for “Far <b>” elsewhere on this site.");
      key("Enter");
      await expect(done).resolves.toBe("saved");
      expect((await getBindings(HOST)).map((b) => b.label)).toEqual(["Far <b>", "Next"]);
    });

    it("warns once for a binding that has only copies on this page", async () => {
      document.body.insertAdjacentHTML("beforeend", "<a>Copy</a><a>Copy</a>");
      const copy = existing("copy", "Copy", "#gone");
      copy.locator.text = "Copy";
      await addBinding(HOST, copy);
      void pickNext();
      await flush();
      await captureAltN();
      expect(session.stage).toBe("conflict");
      expect(overlay.text()).toContain("It already clicks “Copy” on this page.");
    });

    describe("on this page", () => {
      let done: Promise<string>;
      beforeEach(async () => {
        await addBinding(HOST, existing("far", "Far", "#gone"));
        await addBinding(HOST, existing("old", "Other", "#other"));
        done = pickNext();
        await flush();
        await captureAltN();
      });

      it("warns, naming only the binding on this page", () => {
        expect(session.stage).toBe("conflict");
        expect(overlay.text()).toContain("It already clicks “Other” on this page. If you keep both, pressing it clicks the one closest to the cursor.");
        expect(overlay.text()).not.toContain("Far");
        expect(overlay.buttons().map((b) => b.textContent)).toEqual(["Choose another", "Keep both", "Replace"]);
      });

      it("Replace removes only the binding on this page", async () => {
        button("Replace").click();
        await expect(done).resolves.toBe("saved");
        expect((await getBindings(HOST)).map((b) => b.label)).toEqual(["Far", "Next"]);
      });

      it("Keep both keeps every binding", async () => {
        button("Keep both").click();
        await expect(done).resolves.toBe("saved");
        expect((await getBindings(HOST)).map((b) => b.label)).toEqual(["Far", "Other", "Next"]);
      });

      it("Choose another saves nothing and waits for a new combination", async () => {
        button("Choose another").click();
        expect(session.stage).toBe("capture");
        expect(await ids()).toEqual(["far", "old"]);
      });
    });
  });

  it("shows the storage-full message and does not report success", async () => {
    const done = pickNext();
    await flush();
    key("KeyN", { altKey: true });
    await flush();
    fake.state.failNextSetWith = new Error("QUOTA_BYTES quota exceeded");
    key("Enter");
    await flush();
    expect(session.stage).toBe("error");
    expect(overlay.text()).toContain("Storage is full");
    expect(overlay.text()).not.toContain("Saved:");
    button("Close").click();
    await expect(done).resolves.toBe("error");
    expect(await getBindings(HOST)).toEqual([]);
  });

  it("Escape during capture saves nothing", async () => {
    const done = pickNext();
    await flush();
    key("KeyN", { altKey: true });
    await flush();
    key("Escape");
    await expect(done).resolves.toBe("cancelled");
    expect(await getBindings(HOST)).toEqual([]);
  });
});

describe("re-pick", () => {
  const original: Binding = { id: "b1", combo: altN, label: "Other", locator: { tag: "a", cssPath: "#other", id: "other" }, createdAt: 1 };

  it("updates only the target, with no key capture step", async () => {
    await addBinding(HOST, original);
    const done = session.start({ rebind: original });
    expect(overlay.text()).toContain("Re-pick the element for Alt+N");
    document.getElementById("next")!.click();
    await expect(done).resolves.toBe("saved");
    const [b] = await getBindings(HOST);
    expect(b.id).toBe("b1");
    expect(b.combo).toEqual(altN);
    expect(b.locator.id).toBe("next");
    expect(b.label).toBe("Next");
    expect(pageClick).not.toHaveBeenCalled();
  });

  it("Escape keeps the original target", async () => {
    await addBinding(HOST, original);
    const done = session.start({ rebind: original });
    key("Escape");
    await expect(done).resolves.toBe("cancelled");
    expect((await getBindings(HOST))[0]).toEqual(original);
  });
});
