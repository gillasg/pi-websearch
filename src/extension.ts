import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import {
  defaultSettingsPath,
  readSettingsProviderFromFile,
  settingsProviderFromRecord,
} from "./settings.js";
import { createWebsearchTool } from "./tool.js";
import type { WebsearchOptions } from "./types.js";

/**
 * Settings from inside Pi. Pi 1.10.0 exposes ExtensionAPI.getSettings(),
 * but its Settings type is a closed schema, so an unknown `websearch` key
 * may not survive Pi's settings loading. Strategy: try pi.getSettings()
 * first, then fall back to reading ~/.pi/agent/settings.json directly
 * (silent when missing). Both happen at tool-call time, not load time.
 */
function settingsProviderFromPi(pi: ExtensionAPI, options: WebsearchOptions): string | undefined {
  try {
    const getSettings = (pi as { getSettings?: () => unknown }).getSettings;
    if (typeof getSettings === "function") {
      const fromPi = settingsProviderFromRecord(getSettings.call(pi));
      if (fromPi) return fromPi;
    }
  } catch {
    // fall through to the settings file
  }
  return readSettingsProviderFromFile(options.settingsPath ?? defaultSettingsPath());
}

/** Create a Pi InlineExtension factory registering the `websearch` tool. */
export function createWebsearchExtension(options: WebsearchOptions = {}) {
  return (pi: ExtensionAPI): void => {
    pi.registerTool(
      createWebsearchTool({
        ...options,
        getSettingsProvider:
          options.getSettingsProvider ??
          (() => settingsProviderFromPi(pi, options) as WebsearchOptions["settingsProvider"]),
      }),
    );
  };
}

export default createWebsearchExtension();
