import { beforeEach, describe, expect, it } from "vitest";
import type { Locator } from "../../src/shared/locator";
import { elementToShow, labelList, matchBindings } from "../../src/shared/match";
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

describe("copies", () => {
  const exactness = (...bindings: Binding[]) => matchBindings(bindings, document).map((m) => [m.binding.id, m.el.id, m.exact]);
  beforeEach(() => {
    document.body.innerHTML = `<button id="a">Like</button><button id="b">Like</button><button id="c">Share</button>`;
  });

  it("returns the picked element and its copies, without repeats", () => {
    expect(exactness(bind("like", { text: "Like", cssPath: "#b" }))).toEqual([
      ["like", "b", true],
      ["like", "a", false],
    ]);
  });

  it("returns only copies when the picked one cannot be identified", () => {
    expect(exactness(bind("like", { text: "Like" }))).toEqual([
      ["like", "a", false],
      ["like", "b", false],
    ]);
  });

  it("prefers copies over another binding's weak match", () => {
    const ids = exactness(bind("weak", { text: "Old", cssPath: "#c" }), bind("like", { text: "Like" })).map(([id]) => id);
    expect(ids).toEqual(["like", "like"]);
  });

  it("shows the picked element, else the first copy, else nothing", () => {
    expect(elementToShow(bind("like", { text: "Like", cssPath: "#b" }), document)?.id).toBe("b");
    expect(elementToShow(bind("like", { text: "Like" }), document)?.id).toBe("a");
    expect(elementToShow(bind("gone", { text: "Gone" }), document)).toBeNull();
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
