import { beforeEach, describe, expect, it } from "vitest";
import { buildCssPath, buildLocator, copiesOf, isStateClass, labelFor, looksGenerated, matchLocator, resolveLocator, type Locator } from "../../src/shared/locator";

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

describe("copiesOf", () => {
  const all = (sel: string) => Array.from(document.querySelectorAll(sel));

  it("finds copies by test id, even when their names differ", () => {
    document.body.innerHTML = `<button data-testid="like">Like (5)</button><button data-testid="like">Like (6)</button><a data-testid="like">x</a>`;
    expect(copiesOf(buildLocator($("button")), document)).toEqual(all("button"));
  });

  it("finds copies by role and name, but not elements with another name", () => {
    document.body.innerHTML = `<p><button aria-label="Like">1</button></p><p><button aria-label="Like">2</button><button>Share</button></p>`;
    expect(copiesOf(buildLocator($("button")), document)).toEqual(all('[aria-label="Like"]'));
  });

  it("finds copies by text", () => {
    document.body.innerHTML = `<p><span>Like</span></p><p><span>Like</span><span>Share</span></p>`;
    expect(copiesOf(buildLocator($("span")), document)).toEqual([all("span")[0], all("span")[1]]);
  });

  const row = `<li><button><svg></svg></button><button class="del"><svg></svg></button></li>`;
  it.each([".del", ".del svg"])("matches unnamed icons by their place in the component (%s)", (sel) => {
    document.body.innerHTML = `<ul>${row.repeat(3)}</ul>`;
    const loc = buildLocator(all(sel)[2]);
    expect(copiesOf(loc, document)).toEqual(all(sel));
  });

  it("keeps the position of unnamed buttons without classes", () => {
    document.body.innerHTML = `<ul>${"<li><button><svg></svg></button><button><svg></svg></button></li>".repeat(3)}</ul>`;
    expect(copiesOf(buildLocator(all("button")[3]), document)).toEqual([1, 3, 5].map((i) => all("button")[i]));
    expect(copiesOf(buildLocator(all("svg")[3]), document)).toEqual([1, 3, 5].map((i) => all("svg")[i]));
  });

  it("does not take a named element for a copy of an unnamed one", () => {
    document.body.innerHTML = `<ul><li><button></button></li><li><button></button></li><li><button>Buy</button></li></ul>`;
    expect(copiesOf(buildLocator($("button")), document)).toEqual(all("button").slice(0, 2));
  });

  it("ignores hidden copies and returns nothing for a unique element", () => {
    document.body.innerHTML = `<button>Like</button><button hidden>Like</button><button>Share</button>`;
    expect(copiesOf(buildLocator(all("button")[0]), document)).toEqual([]);
    expect(copiesOf(buildLocator(all("button")[2]), document)).toEqual([]);
  });
});

describe("copiesOf with tooltips that remove the title while hovered (reported case)", () => {
  // As saved by the extension: the title was gone at pick time, so there is no name.
  const saved: Locator = {
    tag: "button",
    role: "button",
    cssPath: "#ySBQzg > div.sa-toolbar:nth-of-type(1) > button.sa_pre_icon.sa-tooltip:nth-of-type(4)",
    structuralPath:
      "tr:nth-of-type(9) > td > div.sa_smart_format.sa_input > div.sa_field > div.sa_field__center > div.editor > div.sa-toolbar:nth-of-type(1) > button.sa_pre_icon.sa-tooltip:nth-of-type(4)",
  };
  const tools = [["bold", "Negrito"], ["italic", "Itálico"], ["underline", "Sublinhado"], ["pre", "Realce"], ["topic", "Tópico"]];
  const field = (id: string) => `<div class="sa_smart_format sa_input sa_input__simple"><div class="sa_field"><div class="sa_field__center"><div id="${id}" class="editor">
    <div class="sa-toolbar">${tools.map(([c, t]) => `<button class="sa_${c}_icon sa-tooltip" title="${t}"><div style="display: none;"></div></button>`).join("")}</div>
    <div class="sa-editor-content"><div class="sa-editor" contenteditable="true"><p>x</p></div></div></div></div></div></div>`;
  const highlights = () => Array.from(document.querySelectorAll(".sa_pre_icon"));

  it("finds the same button in every field, inside and outside the table", () => {
    const rows = Array.from({ length: 9 }, (_, i) => `<tr><td>${i < 7 ? "" : field(`f${i}`)}</td></tr>`).join("");
    document.body.innerHTML = `<table><tbody>${rows}</tbody></table><section>${field("other")}</section>`;
    expect(highlights()).toHaveLength(3);
    expect(copiesOf(saved, document)).toEqual(highlights());
    expect(resolveLocator(saved, document)).toBe(highlights()[1]);
  });

  it("still rejects a button with visible text or an aria-label in the same place", () => {
    const row = (attrs: string, text = "") => `<li><button ${attrs}>${text}</button></li>`;
    document.body.innerHTML = `<ul>${row("")}${row('title="Edit"')}${row("", "Buy")}${row('aria-label="Share"')}</ul>`;
    const all = Array.from(document.querySelectorAll("button"));
    expect(copiesOf(buildLocator(all[0]), document)).toEqual(all.slice(0, 2));
  });
});
