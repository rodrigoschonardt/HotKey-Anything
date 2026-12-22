import { isContentMessage, type ContentMessage, type HighlightResponse, type PingResponse, type StartPickResponse } from "../shared/messages";
import { resolveLocator } from "../shared/locator";
import { getBindings } from "../shared/storage";
import { Activator } from "./activate";
import { Overlay } from "./overlay";
import { PickSession } from "./pick";

const hostname = location.hostname;
const overlay = new Overlay(document);
const session = new PickSession({ hostname, overlay });
const activator = new Activator({ hostname, overlay, isPicking: () => session.active });

void activator.start();

async function handle(msg: ContentMessage): Promise<PingResponse | StartPickResponse | HighlightResponse> {
  switch (msg.type) {
    case "ping":
      return { ok: true, hostname };
    case "startPick": {
      if (session.active) return { ok: false, reason: "busy" };
      let rebind;
      if (msg.rebindId) {
        rebind = (await getBindings(hostname)).find((b) => b.id === msg.rebindId);
        if (!rebind) return { ok: false, reason: "unknown-binding" };
      }
      void session.start({ rebind });
      return { ok: true };
    }
    case "highlight": {
      const binding = (await getBindings(hostname)).find((b) => b.id === msg.id);
      const el = binding ? resolveLocator(binding.locator) : null;
      if (!binding || !el) return { found: false };
      el.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
      // Let smooth scrolling settle before measuring for the highlight box.
      setTimeout(() => overlay.flash(el, binding.label), 250);
      return { found: true };
    }
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!isContentMessage(msg)) return false;
  handle(msg).then(sendResponse, (err) => {
    console.error("[Hot Key Anything]", err);
    sendResponse(undefined);
  });
  return true; // async response
});
