import { comboEquals, type Combo } from "./keys";
import type { Locator } from "./locator";

export interface Binding {
  id: string;
  combo: Combo;
  locator: Locator;
  label: string;
  createdAt: number;
}

/** Shape of one stored item: key `site:<hostname>`. */
export interface SiteItem {
  v: 1;
  bindings: Binding[];
}

export const SCHEMA_VERSION = 1 as const;

export class StorageFullError extends Error {
  constructor(cause?: unknown) {
    super("Storage is full: the hotkey could not be saved.");
    this.name = "StorageFullError";
    this.cause = cause;
  }
}

export class DuplicateComboError extends Error {
  constructor(public readonly existing: Binding) {
    super("This key combination is already in use on this site.");
    this.name = "DuplicateComboError";
  }
}

export class BindingNotFoundError extends Error {
  constructor(id: string) {
    super(`No binding with id ${id}.`);
    this.name = "BindingNotFoundError";
  }
}

export function siteKey(hostname: string): string {
  return `site:${hostname}`;
}

export function hostnameFromKey(key: string): string | null {
  return key.startsWith("site:") ? key.slice(5) : null;
}

function area(): chrome.storage.StorageArea {
  return chrome.storage.sync;
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /quota/i.test(msg);
}

/** Reads a stored item, tolerating missing or malformed data. */
export function parseSiteItem(raw: unknown): Binding[] {
  if (!raw || typeof raw !== "object") return [];
  const item = raw as Partial<SiteItem>;
  return Array.isArray(item.bindings) ? item.bindings : [];
}

export async function getBindings(hostname: string): Promise<Binding[]> {
  const key = siteKey(hostname);
  const res = await area().get(key);
  return parseSiteItem(res[key]);
}

async function writeBindings(hostname: string, bindings: Binding[]): Promise<void> {
  const key = siteKey(hostname);
  try {
    if (bindings.length === 0) {
      await area().remove(key);
    } else {
      const item: SiteItem = { v: SCHEMA_VERSION, bindings };
      await area().set({ [key]: item });
    }
  } catch (err) {
    if (isQuotaError(err)) throw new StorageFullError(err);
    throw err;
  }
}

export function findByCombo(bindings: Binding[], combo: Combo): Binding | undefined {
  return bindings.find((b) => comboEquals(b.combo, combo));
}

export function newBindingId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export interface AddOptions {
  /** Replace an existing binding that uses the same combo instead of failing. */
  replace?: boolean;
}

/**
 * Saves a new binding for the site.
 * @throws DuplicateComboError when the combo is taken and `replace` is not set.
 * @throws StorageFullError when the storage quota is exceeded.
 */
export async function addBinding(hostname: string, binding: Binding, opts: AddOptions = {}): Promise<void> {
  const bindings = await getBindings(hostname);
  const existing = findByCombo(bindings, binding.combo);
  if (existing && !opts.replace) throw new DuplicateComboError(existing);
  const next = bindings.filter((b) => !comboEquals(b.combo, binding.combo));
  next.push(binding);
  await writeBindings(hostname, next);
}

export async function deleteBinding(hostname: string, id: string): Promise<void> {
  const bindings = await getBindings(hostname);
  const next = bindings.filter((b) => b.id !== id);
  if (next.length !== bindings.length) await writeBindings(hostname, next);
}

/** Points an existing binding at a new element, keeping its combo. */
export async function updateBindingTarget(hostname: string, id: string, locator: Locator, label: string): Promise<void> {
  const bindings = await getBindings(hostname);
  const idx = bindings.findIndex((b) => b.id === id);
  if (idx < 0) throw new BindingNotFoundError(id);
  bindings[idx] = { ...bindings[idx], locator, label };
  await writeBindings(hostname, bindings);
}
