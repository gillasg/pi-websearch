export type ProviderId = "exa" | "tavily" | "firecrawl" | "parallel" | "tinyfish" | "brave";

export const PROVIDER_IDS: readonly ProviderId[] = [
  "exa",
  "tavily",
  "firecrawl",
  "parallel",
  "tinyfish",
  "brave",
];

/** Keyed providers in deterministic fallback order (exa is always the last resort). */
export const FALLBACK_ORDER: readonly ProviderId[] = [
  "tavily",
  "firecrawl",
  "parallel",
  "tinyfish",
  "brave",
];

export type ExaSearchType = "auto" | "fast" | "deep";
export type ExaLivecrawl = "fallback" | "preferred" | "always";

export interface SearchResult {
  title?: string;
  url: string;
  snippet?: string;
}

export interface WebsearchParams {
  query: string;
  numResults?: number;
  /** Exa only: search type. Not sent to other providers. */
  type?: ExaSearchType;
  /** Exa only: livecrawl mode. Not sent to other providers. */
  livecrawl?: ExaLivecrawl;
  /** Max characters of formatted tool output (truncates cleanly at block boundaries). */
  maxChars?: number;
  /** Per-call provider override. */
  provider?: ProviderId;
}

/**
 * Provider selection, matching OpenCode's `Selection` shape
 * (providerId | "random" | false) plus this package's deterministic
 * "fallback" chain as the default.
 */
export type Selection = ProviderId | "random" | "fallback" | false;

export interface WebsearchOptions {
  /** Selection override. Beats PI_WEBSEARCH_PROVIDER env and settings. */
  selection?: Selection | "disabled";
  /** API key overrides, by provider id. Beats env vars. Never logged. */
  apiKeys?: Partial<Record<ProviderId, string>>;
  /** Env map used for keys/selection. Defaults to process.env. */
  env?: Record<string, string | undefined>;
  /** fetch implementation. Defaults to global fetch. */
  fetchImpl?: typeof fetch;
  /** Per-request timeout in ms. Default 30000. */
  timeoutMs?: number;
  /** Default output cap when the tool call does not pass maxChars. */
  defaultMaxChars?: number;
  /** Random source for "random" selection. Defaults to Math.random. */
  rng?: () => number;
  /** Static settings value (websearch.provider). Beats the settings file. */
  settingsProvider?: Selection | "disabled" | string | null;
  /** Dynamic settings reader (Pi getSettings / settings file). */
  getSettingsProvider?: () => Selection | "disabled" | string | null | undefined;
  /** Path to ~/.pi/agent/settings.json equivalent. Used when no reader returns a value. */
  settingsPath?: string;
}

export interface ProviderAttempt {
  provider: ProviderId;
  outcome: "ok" | "empty" | "error";
  kind?: string;
  detail?: string;
}

export interface SearchOutcome {
  provider: ProviderId;
  results: SearchResult[];
  attempts: ProviderAttempt[];
}
