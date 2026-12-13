import { defaultSettingsPath, readSettingsProviderFromFile, settingsProviderFromRecord, } from "./settings.js";
import { createWebsearchTool } from "./tool.js";
/**
 * Settings from inside Pi. Pi 1.10.0 exposes ExtensionAPI.getSettings(),
 * but its Settings type is a closed schema, so an unknown `websearch` key
 * may not survive Pi's settings loading. Strategy: try pi.getSettings()
 * first, then fall back to reading ~/.pi/agent/settings.json directly
 * (silent when missing). Both happen at tool-call time, not load time.
 */
function settingsProviderFromPi(pi, options) {
    try {
        const getSettings = pi.getSettings;
        if (typeof getSettings === "function") {
            const fromPi = settingsProviderFromRecord(getSettings.call(pi));
            if (fromPi)
                return fromPi;
        }
    }
    catch {
        // fall through to the settings file
    }
    return readSettingsProviderFromFile(options.settingsPath ?? defaultSettingsPath());
}
/** Create a Pi InlineExtension factory registering the `websearch` tool. */
export function createWebsearchExtension(options = {}) {
    return (pi) => {
        pi.registerTool(createWebsearchTool({
            ...options,
            getSettingsProvider: options.getSettingsProvider ??
                (() => settingsProviderFromPi(pi, options)),
        }));
    };
}
export default createWebsearchExtension();
