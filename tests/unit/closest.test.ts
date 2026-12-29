import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closestTo, cursorElement } from "../../src/content/closest";

const $ = (id: string) => document.getElementById(id)!;

describe("closestTo", () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <main id="main"><h1 id="title">Title</h1>
        <div><p id="text1">1</p><div><button id="like1"><i id="icon1"></i></button></div></div>
        <div><p id="text2">2</p><div><button id="like2"></button></div></div>
      </main>
      <aside id="aside"></aside>`;
  });
  const likes = () => [$("like1"), $("like2")];

  it("finds the target in the cursor's component", () => {
    expect(closestTo($("text1"), likes())).toBe($("like1"));
    expect(closestTo($("text2"), likes())).toBe($("like2"));
  });

  it("finds the target when the cursor is on it or inside it", () => {
    expect(closestTo($("like2"), likes())).toBe($("like2"));
    expect(closestTo($("icon1"), likes())).toBe($("like1"));
  });

  it("prefers the outer component's target over nested ones", () => {
    document.body.innerHTML = `
      <div><p id="outer">x</p><button id="reply"></button>
        <div><div><p id="inner">y</p><button id="nested1"></button></div><div><button id="nested2"></button></div></div>
      </div>`;
    const replies = [$("reply"), $("nested1"), $("nested2")];
    expect(closestTo($("outer"), replies)).toBe($("reply"));
    expect(closestTo($("inner"), replies)).toBe($("nested1"));
  });

  it("gives no answer on a tie", () => {
    expect(closestTo($("title"), likes())).toBeNull();
  });

  it("gives no answer outside every component", () => {
    expect(closestTo($("aside"), [$("like1")])).toBeNull();
    expect(closestTo(document.body, [$("like1")])).toBeNull();
    expect(closestTo(document.documentElement, [$("like1")])).toBeNull();
    expect(closestTo(null, [$("like1")])).toBeNull();
  });
});

describe("cursorElement", () => {
  const at = { x: 5, y: 5 };
  beforeEach(() => {
    document.body.innerHTML = `<div id="card"></div><input id="field"><button id="btn"></button>
      <div id="editor" contenteditable="true" tabindex="0"><p id="para">hi</p></div>`;
    document.elementFromPoint = vi.fn(() => $("card")); // jsdom has no layout
  });
  afterEach(() => {
    document.getSelection()?.removeAllRanges();
    Reflect.deleteProperty(document, "elementFromPoint");
  });

  it("uses the focused field over the mouse", () => {
    $("field").focus();
    expect(cursorElement(document, at)).toBe($("field"));
  });

  it("uses the caret's place inside a contenteditable", () => {
    $("editor").focus();
    document.getSelection()!.removeAllRanges();
    expect(cursorElement(document, at)).toBe($("editor"));
    document.getSelection()!.collapse($("para").firstChild, 1);
    expect(cursorElement(document, at)).toBe($("para"));
  });

  it("uses the mouse when focus is on a button or nowhere", () => {
    expect(cursorElement(document, at)).toBe($("card"));
    $("btn").focus();
    expect(cursorElement(document, at)).toBe($("card"));
    expect(document.elementFromPoint).toHaveBeenCalledWith(5, 5);
  });

  it("is null when neither is known", () => {
    expect(cursorElement(document, null)).toBeNull();
  });
});
