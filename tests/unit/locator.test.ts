import { beforeEach, describe, expect, it } from "vitest";
import { buildCssPath, buildLocator, isStateClass, labelFor, looksGenerated, matchLocator, resolveLocator } from "../../src/shared/locator";

beforeEach(() => {
  document.body.innerHTML = "";
});

const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T;

describe("looksGenerated", () => {
  it.each(["css-1x2y3z", ":r1:", "Button_root__a1b2c", "ember12345", "a1b2c3", "3f2b8c1a-1234-4abc"])(
    "flags %s",
    (t) => expect(looksGenerated(t)).toBe(true),
  );
  it.each(["next-button", "btn", "primary", "nav-item", "h1", "col-2"])("keeps %s", (t) =>
    expect(looksGenerated(t)).toBe(false),
  );
});

describe("buildLocator", () => {
  it("captures id, test id, role, accessible name and text", () => {
    document.body.innerHTML = `<button id="next" data-testid="next-btn">Next page</button>`;
    expect(buildLocator($("button"))).toEqual({
      tag: "button",
      cssPath: "#next",
      id: "next",
      testId: "next-btn",
      testIdAttr: "data-testid",
      role: "button",
      accessibleName: "Next page",
      text: "Next page",
      structuralPath: "button",
    });
  });

  it("skips generated ids and classes", () => {
    document.body.innerHTML = `<div><span id=":r5:" class="css-9k2j1x label">Hi</span></div>`;
    const loc = buildLocator($("span"));
    expect(loc.id).toBeUndefined();
    expect(loc.cssPath).not.toContain("css-9k2j1x");
    expect(loc.cssPath).toContain("span.label");
  });

  it("prefers aria-label for the accessible name", () => {
    document.body.innerHTML = `<button aria-label="Like this post"><svg></svg></button>`;
    expect(buildLocator($("button")).accessibleName).toBe("Like this post");
  });

  it("uses data-qa when data-testid is absent", () => {
    document.body.innerHTML = `<a href="#" data-qa="go">Go</a>`;
    const loc = buildLocator($("a"));
    expect(loc.testIdAttr).toBe("data-qa");
    expect(loc.role).toBe("link");
  });

  it("builds a unique cssPath with nth-of-type for siblings", () => {
    document.body.innerHTML = `<ul class="list"><li><button>X</button></li><li><button>X</button></li></ul>`;
    const second = document.querySelectorAll("button")[1];
    const path = buildCssPath(second);
    expect(document.querySelectorAll(path)).toHaveLength(1);
    expect(document.querySelector(path)).toBe(second);
  });

  it("omits text that is too long", () => {
    document.body.innerHTML = `<div class="box">${"word ".repeat(40)}</div>`;
    expect(buildLocator($("div")).text).toBeUndefined();
  });
});

describe("labelFor", () => {
  it("prefers accessible name, then text, then tag, and truncates to 40 chars", () => {
    expect(labelFor({ tag: "button", cssPath: "b", accessibleName: "Next" })).toBe("Next");
    expect(labelFor({ tag: "div", cssPath: "d", text: "Hello" })).toBe("Hello");
    expect(labelFor({ tag: "div", cssPath: "d" })).toBe("div");
    const label = labelFor({ tag: "a", cssPath: "a", accessibleName: "x".repeat(60) });
    expect(label).toHaveLength(40);
    expect(label.endsWith("…")).toBe(true);
  });
});

describe("resolveLocator", () => {
  it("finds the element again after it is removed and re-created", () => {
    document.body.innerHTML = `<main><button data-testid="like">Like</button></main>`;
    const loc = buildLocator($("button"));
    $("main").innerHTML = `<button data-testid="like">Like</button>`; // re-render: new node
    const found = resolveLocator(loc, document);
    expect(found).not.toBeNull();
    expect(found).toBe($("button"));
  });

  it("finds a re-created element by role + name when it has no ids", () => {
    document.body.innerHTML = `<nav><a href="/p/2" class="pager">Next</a></nav>`;
    const loc = buildLocator($("a"));
    document.body.innerHTML = `<section><nav><a href="/p/3" class="pager">Next</a></nav></section>`;
    expect(resolveLocator(loc, document)).toBe($("a"));
  });

  it("falls through to cssPath when text is duplicated", () => {
    document.body.innerHTML = `
      <ul class="rows">
        <li><span>A</span><button>Delete</button></li>
        <li><span>B</span><button>Delete</button></li>
      </ul>`;
    const target = document.querySelectorAll("button")[1];
    const loc = buildLocator(target);
    expect(resolveLocator(loc, document)).toBe(target);
  });

  it("returns null when the element is missing", () => {
    document.body.innerHTML = `<button id="go">Go</button>`;
    const loc = buildLocator($("button"));
    document.body.innerHTML = `<p>Nothing here</p>`;
    expect(resolveLocator(loc, document)).toBeNull();
  });

  it("ignores hidden matches", () => {
    document.body.innerHTML = `<button data-testid="x">Go</button>`;
    const loc = buildLocator($("button"));
    document.body.innerHTML = `<button data-testid="x" style="display:none">Go</button><div hidden><button data-testid="x">Go</button></div>`;
    expect(resolveLocator(loc, document)).toBeNull();
  });

  it("returns the single visible match when a hidden duplicate exists", () => {
    document.body.innerHTML = `<button data-testid="x">Go</button>`;
    const loc = buildLocator($("button"));
    document.body.innerHTML = `<button data-testid="x" style="display:none">Go</button><button data-testid="x" class="real">Go</button>`;
    expect(resolveLocator(loc, document)).toBe($("button.real"));
  });

  it("survives an invalid stored cssPath", () => {
    expect(resolveLocator({ tag: "div", cssPath: "div[[" }, document)).toBeNull();
  });
});

/** Rich-text editor markup like the one reported: identical toolbars, ids regenerated on each load. */
function editors(ids: string[]) {
  return ids
    .map(
      (id) => `<div class="sa_field"><div class="sa_field__center"><div id="${id}" class="editor">
        <div class="sa-toolbar">
          <button class="sa_bold_icon sa-tooltip" title="Negrito"><div style="display:none"></div></button>
          <button class="sa_pre_icon sa-tooltip" title="Realce"><div style="display:none"></div></button>
        </div><div class="sa-editor" contenteditable="true"></div></div></div></div>`,
    )
    .join("");
}

describe("locator robustness", () => {
  it.each(["is-hover", "has-focus", "active", "btn-active", "focus-visible", "selected", "menu_open", "hover"])(
    "treats %s as a state class",
    (c) => expect(isStateClass(c)).toBe(true),
  );
  it.each(["btn", "sa-tooltip", "sa_pre_icon", "nav-item", "activity", "openings"])("keeps %s", (c) =>
    expect(isStateClass(c)).toBe(false),
  );

  it("does not save a hover class present at pick time", () => {
    document.body.innerHTML = `<div class="g"><a class="btn" href="#1">Open</a><a class="btn is-hover" href="#2">Open</a></div>`;
    const target = document.querySelectorAll("a")[1];
    const loc = buildLocator(target);
    expect(loc.cssPath).not.toContain("is-hover");
    // Next load: hover class gone.
    document.body.innerHTML = `<div class="g"><a class="btn" href="#1">Open</a><a class="btn" href="#2">Open</a></div>`;
    expect(resolveLocator(loc, document)).toBe(document.querySelectorAll("a")[1]);
  });

  it("finds the 2nd of two identical toolbars after ids are regenerated (reported case)", () => {
    document.body.innerHTML = editors(["bmcxzj", "bqrstu"]); // ids with no digits pass the "generated" check
    const target = document.querySelectorAll('button[title="Realce"]')[1];
    const loc = buildLocator(target);
    expect(loc.cssPath).toContain("#bqrstu"); // the fragile, id-anchored path
    expect(loc.structuralPath).not.toContain("#");
    expect(loc.dupIndex).toBe(1);
    expect(loc.dupCount).toBe(2);

    document.body.innerHTML = editors(["bzyxwv", "bkjihg"]); // reload: new ids
    expect(resolveLocator(loc, document)).toBe(document.querySelectorAll('button[title="Realce"]')[1]);
  });

  it("falls back to position among duplicates when no path matches", () => {
    document.body.innerHTML = `<section><button title="Realce"></button></section><aside><button title="Realce"></button></aside>`;
    const loc = buildLocator(document.querySelectorAll("button")[1]);
    // Layout changes so neither path matches, but there are still exactly 2 "Realce" buttons.
    document.body.innerHTML = `<main><div><button title="Realce"></button></div><div><p></p><button title="Realce"></button></div></main>`;
    expect(resolveLocator(loc, document)).toBe(document.querySelectorAll("button")[1]);
  });

  it("does not guess by position when the number of duplicates changed", () => {
    document.body.innerHTML = `<section><button title="Realce"></button></section><aside><button title="Realce"></button></aside>`;
    const loc = buildLocator(document.querySelectorAll("button")[1]);
    document.body.innerHTML = `<main>${'<div><button title="Realce"></button></div>'.repeat(3)}</main>`;
    expect(resolveLocator(loc, document)).toBeNull();
  });

  it("does not record a position for unique elements", () => {
    document.body.innerHTML = `<button title="Realce"></button><button title="Negrito"></button>`;
    const loc = buildLocator(document.querySelector("button")!);
    expect(loc.dupIndex).toBeUndefined();
    expect(loc.dupCount).toBeUndefined();
  });
});

describe("matchLocator", () => {
  it("confirms a match by name", () => {
    document.body.innerHTML = `<button>Next</button>`;
    const loc = buildLocator($("button"));
    document.body.innerHTML = `<p>x</p><div><button>Next</button><button>Back</button></div>`;
    expect(matchLocator(loc, document)).toEqual({ el: $("button"), confirmed: true });
  });

  it("marks a path match with a different name as weak", () => {
    document.body.innerHTML = `<button class="primary">Next</button>`;
    const loc = buildLocator($("button"));
    document.body.innerHTML = `<button class="primary">Buy</button>`;
    expect(matchLocator(loc, document)).toEqual({ el: $("button"), confirmed: false });
    expect(resolveLocator(loc, document)).toBe($("button"));
  });

  it("confirms a path match when the locator has no other clues", () => {
    document.body.innerHTML = `<div class="icon"></div>`;
    const loc = buildLocator($(".icon"));
    expect(matchLocator(loc, document)).toEqual({ el: $(".icon"), confirmed: true });
  });

  it("returns null when nothing matches", () => {
    expect(matchLocator({ tag: "button", cssPath: "#gone" }, document)).toBeNull();
  });
});
