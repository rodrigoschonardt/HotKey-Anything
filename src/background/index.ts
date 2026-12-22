import type { ContentMessage } from "../shared/messages";

/** Relays the "start-pick" extension shortcut to the active tab's content script. */
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "start-pick") return;
  const target = tab?.id != null ? tab : (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (target?.id == null) return;
  const msg: ContentMessage = { type: "startPick" };
  try {
    await chrome.tabs.sendMessage(target.id, msg);
  } catch {
    // No content script on this page (chrome:// pages, Web Store, or the tab predates install): nothing to do.
  }
});
