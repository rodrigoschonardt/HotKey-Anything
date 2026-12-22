/** Elements whose built-in activation behavior (navigation, submit, toggle) should run via native click(). */
const NATIVE_CLICK_TAGS = new Set(["a", "button", "input", "label", "summary", "select", "option", "area"]);

function isOffScreen(el: Element, win: Window): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom < 0 || r.right < 0 || r.top > win.innerHeight || r.left > win.innerWidth;
}

/**
 * Clicks an element the way a user would: scroll it into view if needed, then
 * either use the native click() (built-in controls, so default actions run
 * exactly once) or dispatch the full pointer → mouse → click sequence so
 * frameworks that listen to mousedown/pointerdown respond.
 */
export function clickElement(el: Element): void {
  const win = el.ownerDocument.defaultView ?? window;
  if (isOffScreen(el, win) && typeof el.scrollIntoView === "function") {
    el.scrollIntoView({ block: "center", inline: "center" });
  }

  const tag = el.tagName.toLowerCase();
  if (el instanceof win.HTMLElement && NATIVE_CLICK_TAGS.has(tag)) {
    el.click();
    return;
  }

  const r = el.getBoundingClientRect();
  const coords = {
    clientX: r.left + r.width / 2,
    clientY: r.top + r.height / 2,
    screenX: r.left + r.width / 2,
    screenY: r.top + r.height / 2,
  };
  const common = { bubbles: true, cancelable: true, composed: true, button: 0, ...coords };
  const PointerCtor: typeof MouseEvent =
    (win as unknown as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? win.MouseEvent;
  const pointerInit = { ...common, pointerId: 1, pointerType: "mouse", isPrimary: true };

  el.dispatchEvent(new PointerCtor("pointerdown", { ...pointerInit, buttons: 1 }));
  el.dispatchEvent(new win.MouseEvent("mousedown", { ...common, buttons: 1, detail: 1 }));
  if (el instanceof win.HTMLElement || el instanceof win.SVGElement) el.focus?.({ preventScroll: true });
  el.dispatchEvent(new PointerCtor("pointerup", { ...pointerInit, buttons: 0 }));
  el.dispatchEvent(new win.MouseEvent("mouseup", { ...common, buttons: 0, detail: 1 }));
  el.dispatchEvent(new win.MouseEvent("click", { ...common, buttons: 0, detail: 1 }));
}
