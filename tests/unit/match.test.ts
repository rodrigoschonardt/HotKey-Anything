import { beforeEach, describe, expect, it } from "vitest";
import type { Locator } from "../../src/shared/locator";
import { labelList, matchBindings } from "../../src/shared/match";
import type { Binding } from "../../src/shared/storage";

const combo = { code: "KeyN", ctrl: false, alt: true, shift: false, meta: false };
const bind = (id: string, locator: Partial<Locator>): Binding => ({
  id,
  combo,
  label: id,
  locator: { tag: "button", cssPath: "#gone", ...locator },
  createdAt: 1,
});
const result = (...bindings: Binding[]) => matchBindings(bindings, document).map((m) => [m.binding.id, m.el.id, m.confirmed]);

beforeEach(() => {
  document.body.innerHTML = `<button id="a">Next</button><button id="b">Like</button>`;
});

describe("matchBindings", () => {
  it("returns nothing when no element is on the page", () => {
    expect(result(bind("x", {}), bind("y", {}))).toEqual([]);
  });

  it("returns only the binding whose element is on the page", () => {
    expect(result(bind("x", {}), bind("next", { text: "Next" }))).toEqual([["next", "a", true]]);
  });

  it("returns every confirmed match", () => {
    expect(result(bind("next", { text: "Next" }), bind("like", { text: "Like" }))).toEqual([
      ["next", "a", true],
      ["like", "b", true],
    ]);
  });

  it("prefers confirmed matches over weak ones", () => {
    expect(result(bind("weak", { text: "Old", cssPath: "#a" }), bind("like", { text: "Like" }))).toEqual([["like", "b", true]]);
  });

  it("uses weak matches when nothing is confirmed", () => {
    expect(result(bind("weak", { text: "Old", cssPath: "#a" }))).toEqual([["weak", "a", false]]);
  });
});

describe("labelList", () => {
  it("joins labels for messages", () => {
    const [a, b, c] = ["A", "B", "C"].map((l) => bind(l, {}));
    expect(labelList([a])).toBe("“A”");
    expect(labelList([a, b])).toBe("“A” and “B”");
    expect(labelList([a, b, c])).toBe("“A”, “B” and “C”");
  });
});
