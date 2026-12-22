import { beforeEach, describe, expect, it } from "vitest";
import {
  addBinding,
  BindingNotFoundError,
  deleteBinding,
  DuplicateComboError,
  getBindings,
  siteKey,
  StorageFullError,
  updateBindingTarget,
  type Binding,
} from "../../src/shared/storage";
import { installFakeChrome, type FakeChrome } from "./helpers/fakeChrome";

const altN = { code: "KeyN", ctrl: false, alt: true, shift: false, meta: false };
const shiftL = { code: "KeyL", ctrl: false, alt: false, shift: true, meta: false };

const binding = (id: string, combo = altN, label = "Next"): Binding => ({
  id,
  combo,
  label,
  locator: { tag: "button", cssPath: `#${id}` },
  createdAt: 1,
});

let fake: FakeChrome;
beforeEach(() => {
  fake = installFakeChrome();
});

describe("storage", () => {
  it("stores bindings per hostname as {v:1, bindings}", async () => {
    await addBinding("example.com", binding("a"));
    expect(fake.data.get(siteKey("example.com"))).toEqual({ v: 1, bindings: [binding("a")] });
    expect(await getBindings("example.com")).toHaveLength(1);
    expect(await getBindings("other.org")).toEqual([]);
  });

  it("rejects a duplicate combo on the same site", async () => {
    await addBinding("example.com", binding("a"));
    await expect(addBinding("example.com", binding("b"))).rejects.toBeInstanceOf(DuplicateComboError);
    expect((await getBindings("example.com")).map((b) => b.id)).toEqual(["a"]);
  });

  it("exposes the existing binding on duplicate errors", async () => {
    await addBinding("example.com", binding("a"));
    const err = await addBinding("example.com", binding("b")).catch((e) => e);
    expect(err.existing.id).toBe("a");
  });

  it("replaces the existing binding when asked", async () => {
    await addBinding("example.com", binding("a"));
    await addBinding("example.com", binding("b"), { replace: true });
    expect((await getBindings("example.com")).map((b) => b.id)).toEqual(["b"]);
  });

  it("allows the same combo on different sites", async () => {
    await addBinding("example.com", binding("a"));
    await addBinding("other.org", binding("b"));
    expect(await getBindings("other.org")).toHaveLength(1);
  });

  it("deletes a binding and removes the item when empty", async () => {
    await addBinding("example.com", binding("a"));
    await addBinding("example.com", binding("b", shiftL));
    await deleteBinding("example.com", "a");
    expect((await getBindings("example.com")).map((b) => b.id)).toEqual(["b"]);
    await deleteBinding("example.com", "b");
    expect(fake.data.has(siteKey("example.com"))).toBe(false);
  });

  it("updates only the target of a binding", async () => {
    await addBinding("example.com", binding("a"));
    await updateBindingTarget("example.com", "a", { tag: "a", cssPath: "a.next" }, "Next page");
    const [b] = await getBindings("example.com");
    expect(b.combo).toEqual(altN);
    expect(b.locator).toEqual({ tag: "a", cssPath: "a.next" });
    expect(b.label).toBe("Next page");
  });

  it("throws BindingNotFoundError when updating an unknown id", async () => {
    await expect(updateBindingTarget("example.com", "zzz", { tag: "a", cssPath: "a" }, "x")).rejects.toBeInstanceOf(
      BindingNotFoundError,
    );
  });

  it("surfaces quota failures as StorageFullError and does not save", async () => {
    fake.state.failNextSetWith = new Error("QUOTA_BYTES quota exceeded");
    await expect(addBinding("example.com", binding("a"))).rejects.toBeInstanceOf(StorageFullError);
    expect(await getBindings("example.com")).toEqual([]);
  });

  it("passes through other storage errors unchanged", async () => {
    fake.state.failNextSetWith = new Error("boom");
    await expect(addBinding("example.com", binding("a"))).rejects.toThrow("boom");
  });

  it("tolerates malformed stored data", async () => {
    fake.data.set(siteKey("example.com"), "garbage");
    expect(await getBindings("example.com")).toEqual([]);
  });
});
