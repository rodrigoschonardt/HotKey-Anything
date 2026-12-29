/**
 * Element locators: record several independent clues about an element at bind
 * time, then try them in order at activation time. The first clue that matches
 * exactly one connected, visible element wins.
 */
export interface Locator {
  tag: string;
  cssPath: string;
  id?: string;
  testId?: string;
  /** Attribute the testId came from: data-testid, data-test or data-qa. */
  testIdAttr?: string;
  role?: string;
  accessibleName?: string;
  text?: string;
  /** Same kind of selector as cssPath but built without ids (some widgets regenerate ids on every load). */
  structuralPath?: string;
  /** Position among visible elements sharing this element's role + name (or text), when that clue is ambiguous. */
  dupIndex?: number;
  /** How many such duplicates there were at bind time; the position is trusted only if the count is unchanged. */
  dupCount?: number;
}

const TEST_ID_ATTRS = ["data-testid", "data-test", "data-qa"] as const;
const MAX_NAME = 100;
const MAX_TEXT = 80;
const MAX_LABEL = 40;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

export function cssEscape(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(value);
  // Minimal fallback (jsdom has no CSS.escape): escape anything that is not a safe identifier char.
  return value
    .replace(/[^a-zA-Z0-9_\u00A0-\uFFFF-]/g, (ch) => `\\${ch}`)
    .replace(/^(\d)/, "\\3$1 ")
    .replace(/^-(\d)/, "-\\3$1 ");
}

function attrSelector(attr: string, value: string): string {
  return `[${attr}="${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"]`;
}

/** Heuristic: ids and classes produced by build tools or frameworks, which change between builds or renders. */
export function looksGenerated(token: string): boolean {
  if (!token) return true;
  if (token.includes(":")) return true; // React useId (":r1:")
  if (/\d{4,}/.test(token)) return true; // long numbers: ember1234, item-829341
  if (/^(css|sc|jsx|emotion|styled|svelte|chakra|mui)-/i.test(token) && /\d/.test(token)) return true;
  if (/__[a-zA-Z0-9_-]{5,}$/.test(token) && /\d/.test(token.split("__").pop() ?? "")) return true; // CSS modules
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(token)) return true; // UUID
  // Unseparated mix of letters and 2+ digits, e.g. "a1b2c3", "x9Fk2Lq".
  if (token.length >= 5 && !/[-_]/.test(token) && /[a-zA-Z]/.test(token) && /\d.*\d/.test(token)) return true;
  return false;
}

export function normalizeText(s: string | null | undefined): string {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

function elementText(el: Element): string {
  const raw = el instanceof HTMLElement && typeof el.innerText === "string" && el.innerText ? el.innerText : el.textContent;
  return normalizeText(raw);
}

const INPUT_ROLES: Record<string, string> = {
  button: "button",
  submit: "button",
  reset: "button",
  image: "button",
  checkbox: "checkbox",
  radio: "radio",
  range: "slider",
  search: "searchbox",
  email: "textbox",
  tel: "textbox",
  text: "textbox",
  url: "textbox",
  number: "spinbutton",
};

/** Explicit role, or the implicit role of common interactive elements. */
export function roleOf(el: Element): string | undefined {
  const explicit = el.getAttribute("role")?.trim().split(/\s+/)[0];
  if (explicit) return explicit;
  const tag = el.tagName.toLowerCase();
  switch (tag) {
    case "button":
    case "summary":
      return "button";
    case "a":
      return el.hasAttribute("href") ? "link" : undefined;
    case "input":
      return INPUT_ROLES[(el.getAttribute("type") ?? "text").toLowerCase()];
    case "select":
      return "combobox";
    case "textarea":
      return "textbox";
    case "img":
      return "img";
    default:
      return undefined;
  }
}

/** A simplified accessible name: aria-label(ledby), labels, alt/title/value, then text. */
export function accessibleNameOf(el: Element): string | undefined {
  const doc = el.ownerDocument;
  const aria = normalizeText(el.getAttribute("aria-label"));
  if (aria) return aria.slice(0, MAX_NAME);

  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const text = normalizeText(
      labelledBy
        .split(/\s+/)
        .map((id) => doc.getElementById(id)?.textContent ?? "")
        .join(" "),
    );
    if (text) return text.slice(0, MAX_NAME);
  }

  if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    const labels = el.labels ? Array.from(el.labels) : [];
    const text = normalizeText(labels.map((l) => l.textContent).join(" "));
    if (text) return text.slice(0, MAX_NAME);
    if (el instanceof HTMLInputElement && ["button", "submit", "reset"].includes(el.type) && el.value) {
      return normalizeText(el.value).slice(0, MAX_NAME);
    }
  }

  const alt = normalizeText(el.getAttribute("alt"));
  if (alt) return alt.slice(0, MAX_NAME);

  const role = roleOf(el);
  if (role && ["button", "link", "tab", "menuitem", "option", "checkbox", "radio", "switch"].includes(role)) {
    const text = elementText(el);
    if (text) return text.slice(0, MAX_NAME);
    const img = el.querySelector("img[alt], svg[aria-label]");
    const imgName = img ? normalizeText(img.getAttribute("alt") ?? img.getAttribute("aria-label")) : "";
    if (imgName) return imgName.slice(0, MAX_NAME);
  }

  const title = normalizeText(el.getAttribute("title"));
  if (title) return title.slice(0, MAX_NAME);
  return undefined;
}

/** Classes pages add temporarily (often while the pointer is over an element), which won't be there next load. */
export function isStateClass(token: string): boolean {
  if (/^(is|has)[-_]/i.test(token)) return true;
  return /(^|[-_])(hover|hovered|hovering|active|focus|focused|focus-visible|focus-within|selected|open|opened|expanded|checked|pressed|current|highlight|highlighted)$/i.test(
    token,
  );
}

function stableClasses(el: Element): string[] {
  return Array.from(el.classList)
    .filter((c) => !looksGenerated(c) && !isStateClass(c))
    .slice(0, 2);
}

function uniqueIn(doc: Document | ParentNode, selector: string): boolean {
  try {
    return doc.querySelectorAll(selector).length === 1;
  } catch {
    return false;
  }
}

/**
 * A short selector that is unique in the document at the time it is built.
 * With `useIds: false` no ids are used, so it survives ids regenerated on reload.
 */
export function buildCssPath(el: Element, { useIds = true }: { useIds?: boolean } = {}): string {
  const doc = el.ownerDocument;
  const segments: string[] = [];
  let node: Element | null = el;

  while (node && node !== doc.documentElement) {
    const tag = node.tagName.toLowerCase();
    if (useIds && node.id && !looksGenerated(node.id) && uniqueIn(doc, `#${cssEscape(node.id)}`)) {
      segments.unshift(`#${cssEscape(node.id)}`);
      break;
    }
    let segment = tag + stableClasses(node).map((c) => `.${cssEscape(c)}`).join("");
    const parent: Element | null = node.parentElement;
    if (parent) {
      const current = node;
      const sameTag = Array.from(parent.children).filter((s) => s.tagName === current.tagName);
      if (sameTag.length > 1) segment += `:nth-of-type(${sameTag.indexOf(current) + 1})`;
    }
    segments.unshift(segment);
    if (uniqueIn(doc, segments.join(" > "))) break;
    if (tag === "body") break;
    node = parent;
  }
  return segments.join(" > ");
}

// ---------------------------------------------------------------------------
// Build
// ---------------------------------------------------------------------------

export function buildLocator(el: Element): Locator {
  const doc = el.ownerDocument;
  const tag = el.tagName.toLowerCase();
  const locator: Locator = { tag, cssPath: buildCssPath(el) };

  if (el.id && !looksGenerated(el.id) && uniqueIn(doc, `#${cssEscape(el.id)}`)) locator.id = el.id;

  for (const attr of TEST_ID_ATTRS) {
    const value = el.getAttribute(attr);
    if (value && !looksGenerated(value)) {
      locator.testId = value;
      locator.testIdAttr = attr;
      break;
    }
  }

  const role = roleOf(el);
  if (role) locator.role = role;
  const name = accessibleNameOf(el);
  if (name) locator.accessibleName = name;

  const text = elementText(el);
  if (text && text.length <= MAX_TEXT) locator.text = text;

  const structural = buildCssPath(el, { useIds: false });
  if (structural !== locator.cssPath) locator.structuralPath = structural;

  const dups = duplicateGroup(locator, doc);
  if (dups && dups.length > 1 && dups.includes(el)) {
    locator.dupIndex = dups.indexOf(el);
    locator.dupCount = dups.length;
  }

  return locator;
}

export function labelFor(locator: Locator): string {
  const raw = locator.accessibleName || locator.text || locator.tag;
  return raw.length > MAX_LABEL ? `${raw.slice(0, MAX_LABEL - 1)}…` : raw;
}

// ---------------------------------------------------------------------------
// Resolve
// ---------------------------------------------------------------------------

export function isVisible(el: Element): boolean {
  if (!el.isConnected) return false;
  const withCheck = el as Element & { checkVisibility?: (opts?: object) => boolean };
  if (typeof withCheck.checkVisibility === "function") {
    return withCheck.checkVisibility({ visibilityProperty: true });
  }
  // Fallback for environments without checkVisibility (e.g. jsdom).
  const win = el.ownerDocument.defaultView;
  for (let n: Element | null = el; n; n = n.parentElement) {
    if (n instanceof HTMLElement && n.hidden) return false;
    const style = win?.getComputedStyle(n);
    if (style && (style.display === "none" || (n === el && style.visibility === "hidden"))) return false;
  }
  return true;
}

function queryAll(doc: Document, selector: string): Element[] {
  try {
    return Array.from(doc.querySelectorAll(selector));
  } catch {
    return [];
  }
}

const byRoleAndName = (loc: Locator, doc: Document) =>
  queryAll(doc, loc.tag).filter((el) => roleOf(el) === loc.role && accessibleNameOf(el) === loc.accessibleName);
const byText = (loc: Locator, doc: Document) => queryAll(doc, loc.tag).filter((el) => elementText(el) === loc.text);

/** Visible elements sharing the locator's strongest content clue (role + name, else text), in document order. */
function duplicateGroup(loc: Locator, doc: Document): Element[] | null {
  if (loc.role && loc.accessibleName) return byRoleAndName(loc, doc).filter(isVisible);
  if (loc.text) return byText(loc, doc).filter(isVisible);
  return null;
}

type Strategy = (loc: Locator, doc: Document) => Element[] | null;

const STRATEGIES: Strategy[] = [
  (loc, doc) => (loc.id ? queryAll(doc, attrSelector("id", loc.id)) : null),
  (loc, doc) => (loc.testId && loc.testIdAttr ? queryAll(doc, attrSelector(loc.testIdAttr, loc.testId)) : null),
  (loc, doc) => (loc.role && loc.accessibleName ? byRoleAndName(loc, doc) : null),
  (loc, doc) => (loc.text ? byText(loc, doc) : null),
  (loc, doc) => (loc.cssPath ? queryAll(doc, loc.cssPath) : null),
  (loc, doc) => (loc.structuralPath ? queryAll(doc, loc.structuralPath) : null),
  // Last resort: the Nth of the duplicates, only if the page still has the same number of them.
  (loc, doc) => {
    if (loc.dupIndex === undefined || loc.dupCount === undefined) return null;
    const dups = duplicateGroup(loc, doc);
    return dups && dups.length === loc.dupCount ? [dups[loc.dupIndex]] : null;
  },
];

export interface LocatorMatch {
  el: Element;
  /** False when the element was found by position only and agrees with none of the recorded id, test id, name or text. */
  confirmed: boolean;
}

function agreesWithClues(loc: Locator, el: Element): boolean {
  const checks: boolean[] = [];
  if (loc.id) checks.push(el.id === loc.id);
  if (loc.testId && loc.testIdAttr) checks.push(el.getAttribute(loc.testIdAttr) === loc.testId);
  if (loc.role && loc.accessibleName) checks.push(roleOf(el) === loc.role && accessibleNameOf(el) === loc.accessibleName);
  if (loc.text) checks.push(elementText(el) === loc.text);
  // With no clues recorded there is nothing to contradict the match.
  return checks.length === 0 || checks.includes(true);
}

/** Finds the element a locator describes, or null if no strategy yields exactly one visible match. */
export function matchLocator(locator: Locator, doc: Document = document): LocatorMatch | null {
  for (const strategy of STRATEGIES) {
    const candidates = strategy(locator, doc);
    if (!candidates) continue;
    const visible = candidates.filter(isVisible);
    if (visible.length === 1) return { el: visible[0], confirmed: agreesWithClues(locator, visible[0]) };
  }
  return null;
}

/** Like matchLocator, for callers that only need the element. */
export function resolveLocator(locator: Locator, doc: Document = document): Element | null {
  return matchLocator(locator, doc)?.el ?? null;
}

/**
 * The id-free path without the positions of its containers, so it matches the
 * same place in every copy of a repeated component. Positions are kept from the
 * button or link inward (or on the element itself), so neighbors stay distinct.
 * Outer wrappers without a class (table cells, plain divs) are layout, not part of
 * the component, so they are left out when something inside them has a class.
 */
function repeatedPath(loc: Locator): string | null {
  const path = loc.structuralPath ?? loc.cssPath;
  if (!path || path.startsWith("#")) return null;
  const segments = path.split(" > ");
  const control = segments.findIndex((s) => /^(button|a)(?![\w-])/.test(s));
  const keepFrom = control < 0 ? segments.length - 1 : control;
  const relaxed = segments.map((s, i) => (i < keepFrom ? s.replace(/:nth-of-type\(\d+\)$/, "") : s));
  const component = relaxed.slice(0, keepFrom).findIndex((s) => s.includes("."));
  return relaxed.slice(Math.max(component, 0)).join(" > ");
}

/**
 * Whether an element in the same place has the described name, or lack of one.
 * A tooltip title doesn't count as a different name: many pages remove it while
 * the button is hovered, which is when it was picked.
 */
function sameName(loc: Locator, el: Element): boolean {
  const name = accessibleNameOf(el);
  if (name === loc.accessibleName) return true;
  return !loc.accessibleName && name === normalizeText(el.getAttribute("title")).slice(0, MAX_NAME);
}

/**
 * Visible copies of the described element, itself included, in document order.
 * Empty when it is not repeated on the page.
 */
export function copiesOf(loc: Locator, doc: Document = document): Element[] {
  const groups: Element[][] = [];
  if (loc.testId && loc.testIdAttr) {
    groups.push(queryAll(doc, attrSelector(loc.testIdAttr, loc.testId)).filter((el) => el.tagName.toLowerCase() === loc.tag));
  }
  if (loc.role && loc.accessibleName) groups.push(byRoleAndName(loc, doc));
  if (loc.text) groups.push(byText(loc, doc));
  if (!groups.length) {
    const path = repeatedPath(loc);
    const same = (el: Element) => roleOf(el) === loc.role && sameName(loc, el) && !elementText(el);
    if (path) groups.push(queryAll(doc, path).filter(same));
  }
  for (const group of groups) {
    const visible = group.filter(isVisible);
    if (visible.length > 1) return visible;
  }
  return [];
}
