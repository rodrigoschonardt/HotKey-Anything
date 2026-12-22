import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json" with { type: "json" };

export default defineManifest<string>({
  manifest_version: 3,
  name: "Hot Key Anything",
  description: "Bind a key press to any element on a page and click it with one keystroke.",
  version: pkg.version,
  permissions: ["storage", "activeTab", "scripting"],
  background: {
    service_worker: "src/background/index.ts",
    type: "module",
  },
  action: {
    default_title: "Hot Key Anything",
    default_popup: "src/popup/index.html",
  },
  content_scripts: [
    {
      matches: ["<all_urls>"],
      js: ["src/content/index.ts"],
      run_at: "document_idle",
      all_frames: false,
    },
  ],
  commands: {
    "start-pick": {
      suggested_key: { default: "Alt+Shift+K" },
      description: "Pick an element on the page and bind a hotkey to it",
    },
  },
});
