import { deepActiveElement, isEditable } from "./editable";

export interface Point {
  x: number;
  y: number;
}

/**
 * The element the user is working in: where they are typing, or else what is
 * under the mouse right now. Always an element of the main document, so a
 * cursor inside a shadow root is represented by its host.
 */
export function cursorElement(doc: Document, pointer: Point | null): Element | null {
  const focused = doc.activeElement;
  if (focused && isEditable(deepActiveElement(doc))) {
    // One large contenteditable can hold several components: use the caret's place in it.
    const node = doc.getSelection()?.anchorNode;
    const caret = node instanceof Element ? node : node?.parentElement;
    return caret && focused.contains(caret) ? caret : focused;
  }
  return pointer ? doc.elementFromPoint(pointer.x, pointer.y) : null;
}

function levelsBelow(container: Element, el: Element): number {
  let levels = 0;
  for (let n: Element | null = el; n && n !== container; n = n.parentElement) levels++;
  return levels;
}

/**
 * Walks up from `origin` to the nearest container holding any of the elements,
 * then picks the one fewest levels down in it. Null when two are equally close,
 * or when only the page itself holds them.
 */
export function closestTo(origin: Element | null, elements: Element[]): Element | null {
  const { body, documentElement } = origin?.ownerDocument ?? {};
  for (let box = origin; box && box !== body && box !== documentElement; box = box.parentElement) {
    const container = box;
    const inside = elements.filter((el) => container.contains(el)).map((el) => ({ el, levels: levelsBelow(container, el) }));
    if (!inside.length) continue;
    const fewest = Math.min(...inside.map((i) => i.levels));
    const nearest = inside.filter((i) => i.levels === fewest);
    return nearest.length === 1 ? nearest[0].el : null;
  }
  return null;
}
