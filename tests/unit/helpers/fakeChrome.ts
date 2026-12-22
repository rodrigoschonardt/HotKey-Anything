import { vi } from "vitest";

type ChangeListener = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => void;
type MessageListener = (msg: unknown, sender: unknown, sendResponse: (r: unknown) => void) => boolean | void;

/**
 * Minimal in-memory stand-in for the `chrome` APIs the extension uses.
 * Install with `installFakeChrome()` in a test's beforeEach.
 */
export function createFakeChrome() {
  const data = new Map<string, unknown>();
  const changeListeners = new Set<ChangeListener>();
  const messageListeners = new Set<MessageListener>();
  const state = { failNextSetWith: null as Error | null };

  const emit = (changes: Record<string, chrome.storage.StorageChange>) => {
    for (const l of changeListeners) l(changes, "sync");
  };

  const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

  const sync = {
    async get(keys?: string | string[] | null) {
      const out: Record<string, unknown> = {};
      const list = keys == null ? [...data.keys()] : Array.isArray(keys) ? keys : [keys];
      for (const k of list) if (data.has(k)) out[k] = clone(data.get(k));
      return out;
    },
    async set(items: Record<string, unknown>) {
      if (state.failNextSetWith) {
        const err = state.failNextSetWith;
        state.failNextSetWith = null;
        throw err;
      }
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const [k, v] of Object.entries(items)) {
        changes[k] = { oldValue: clone(data.get(k)), newValue: clone(v) };
        data.set(k, clone(v));
      }
      emit(changes);
    },
    async remove(keys: string | string[]) {
      const changes: Record<string, chrome.storage.StorageChange> = {};
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        if (data.has(k)) {
          changes[k] = { oldValue: clone(data.get(k)) };
          data.delete(k);
        }
      }
      if (Object.keys(changes).length) emit(changes);
    },
  };

  const chromeFake = {
    storage: {
      sync,
      onChanged: {
        addListener: (l: ChangeListener) => changeListeners.add(l),
        removeListener: (l: ChangeListener) => changeListeners.delete(l),
      },
    },
    runtime: {
      onMessage: {
        addListener: (l: MessageListener) => messageListeners.add(l),
        removeListener: (l: MessageListener) => messageListeners.delete(l),
      },
      lastError: undefined as undefined | { message: string },
    },
    tabs: {
      query: vi.fn(async () => [] as chrome.tabs.Tab[]),
      sendMessage: vi.fn(async (_tabId: number, _msg: unknown): Promise<unknown> => undefined),
    },
    commands: {
      onCommand: { addListener: vi.fn() },
    },
  };

  /** Delivers a runtime message to listeners registered in this context; resolves with the response. */
  function dispatchMessage(msg: unknown): Promise<unknown> {
    return new Promise((resolve) => {
      let async = false;
      for (const l of messageListeners) {
        if (l(msg, {}, resolve) === true) async = true;
      }
      if (!async) resolve(undefined);
    });
  }

  return { chrome: chromeFake, data, state, dispatchMessage, changeListeners, messageListeners };
}

export type FakeChrome = ReturnType<typeof createFakeChrome>;

export function installFakeChrome(): FakeChrome {
  const fake = createFakeChrome();
  (globalThis as unknown as { chrome: unknown }).chrome = fake.chrome;
  return fake;
}
