import { WebsearchError } from "./errors.js";
import { PROVIDERS, PROVIDER_ENV } from "./providers/registry.js";
import { defaultSettingsPath, readSettingsProviderFromFile } from "./settings.js";
import {
  FALLBACK_ORDER,
  PROVIDER_IDS,
  type ProviderId,
  type Selection,
  type WebsearchOptions,
} from "./types.js";

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && (PROVIDER_IDS as readonly string[]).includes(value);
}

export function normalizeSelection(value: unknown): Selection | undefined {
  if (value === undefined || value === null || value === false) {
    return value === false ? false : undefined;
  }
  if (typeof value !== "string") {
    throw new WebsearchError(
      "unknown-provider",
      `Invalid websearch provider selection: ${String(value)}. Valid values: ${PROVIDER_IDS.join(", ")}, random, fallback, false.`,
    );
  }
  const v = value.trim().toLowerCase();
  if (v === "" || v === "null" || v === "undefined") return undefined;
  if (v === "false" || v === "disabled" || v === "none") return false;
  if (v === "random" || v === "fallback") return v;
  if (isProviderId(v)) return v;
  throw new WebsearchError(
    "unknown-provider",
    `Unknown websearch provider "${value}". Valid values: ${PROVIDER_IDS.join(", ")}, random, fallback, false.`,
  );
}

export function envOf(options: WebsearchOptions): Record<string, string | undefined> {
  return options.env ?? process.env;
}

export function apiKeyFor(
  id: ProviderId,
  options: WebsearchOptions,
  env: Record<string, string | undefined> = envOf(options),
): string | undefined {
  const override = options.apiKeys?.[id]?.trim();
  if (override) return override;
  const fromEnv = env[PROVIDER_ENV[id]]?.trim();
  return fromEnv ? fromEnv : undefined;
}

function settingsSelection(options: WebsearchOptions): Selection | undefined {
  const fromReader = options.getSettingsProvider?.();
  const normalized = normalizeSelection(fromReader);
  if (normalized !== undefined) return normalized;
  if (options.settingsProvider !== undefined && options.settingsProvider !== null) {
    return normalizeSelection(String(options.settingsProvider));
  }
  const fromFile = readSettingsProviderFromFile(options.settingsPath ?? defaultSettingsPath());
  return normalizeSelection(fromFile);
}

/**
 * Resolve selection: explicit option > PI_WEBSEARCH_PROVIDER env >
 * settings websearch.provider > "fallback".
 */
export function resolveSelection(options: WebsearchOptions = {}): Selection {
  const explicit = normalizeSelection(options.selection);
  if (explicit !== undefined) return explicit;
  const env = envOf(options);
  const fromEnv = normalizeSelection(env.PI_WEBSEARCH_PROVIDER?.trim() ? env.PI_WEBSEARCH_PROVIDER : undefined);
  if (fromEnv !== undefined) return fromEnv;
  const fromSettings = settingsSelection(options);
  if (fromSettings !== undefined) return fromSettings;
  return "fallback";
}

/** Providers usable right now: keyed ones with a key present, plus keyless exa. */
export function configuredProviders(options: WebsearchOptions = {}): ProviderId[] {
  const env = envOf(options);
  const keyed = FALLBACK_ORDER.filter((id) => Boolean(apiKeyFor(id, options, env)));
  return [...keyed, "exa"];
}

export function providerEnvVar(id: ProviderId): string {
  return PROVIDER_ENV[id];
}

export function providerName(id: ProviderId): string {
  return PROVIDERS[id].name;
}
