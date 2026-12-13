import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export function defaultSettingsPath(): string {
  return join(homedir(), ".pi", "agent", "settings.json");
}

/** Pull websearch.provider out of an arbitrary settings-shaped value. */
export function settingsProviderFromRecord(settings: unknown): string | undefined {
  if (!settings || typeof settings !== "object") return undefined;
  const websearch = (settings as Record<string, unknown>).websearch;
  if (!websearch || typeof websearch !== "object") return undefined;
  const provider = (websearch as Record<string, unknown>).provider;
  return typeof provider === "string" && provider.trim() ? provider.trim() : undefined;
}

/**
 * Read websearch.provider from a settings.json file synchronously.
 * Missing/unreadable/invalid files are silently treated as unset.
 */
export function readSettingsProviderFromFile(path: string): string | undefined {
  try {
    const raw = readFileSync(path, "utf8");
    return settingsProviderFromRecord(JSON.parse(raw));
  } catch {
    return undefined;
  }
}
