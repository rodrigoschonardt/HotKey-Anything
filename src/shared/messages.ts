/** Messages sent to the content script (from the popup or the background worker). */
export type ContentMessage =
  | { type: "ping" }
  | { type: "startPick"; rebindId?: string }
  | { type: "highlight"; id: string };

/** The content script reports its hostname, so callers need not read tab.url (hidden without activeTab). */
export type PingResponse = { ok: true; hostname: string };

export type StartPickResponse = { ok: true } | { ok: false; reason: "busy" | "unknown-binding" };

export type HighlightResponse = { found: boolean };

export interface ResponseMap {
  ping: PingResponse;
  startPick: StartPickResponse;
  highlight: HighlightResponse;
}

export type ResponseFor<M extends ContentMessage> = ResponseMap[M["type"]];

/** Type-safe wrapper around chrome.tabs.sendMessage. Rejects if no content script answers. */
export function sendToTab<M extends ContentMessage>(tabId: number, msg: M): Promise<ResponseFor<M>> {
  return chrome.tabs.sendMessage(tabId, msg) as Promise<ResponseFor<M>>;
}

export function isContentMessage(value: unknown): value is ContentMessage {
  if (!value || typeof value !== "object") return false;
  const t = (value as { type?: unknown }).type;
  return t === "ping" || t === "startPick" || t === "highlight";
}
