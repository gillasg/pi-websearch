import { WebsearchError } from "./errors.js";
import { DEFAULT_TIMEOUT_MS } from "./http.js";
import { PROVIDERS } from "./providers/registry.js";
import type { ProviderCtx } from "./providers/provider.js";
import {
  apiKeyFor,
  configuredProviders,
  envOf,
  isProviderId,
  resolveSelection,
} from "./selection.js";
import {
  FALLBACK_ORDER,
  type ProviderAttempt,
  type ProviderId,
  type SearchOutcome,
  type WebsearchOptions,
  type WebsearchParams,
} from "./types.js";

async function runProvider(
  id: ProviderId,
  params: WebsearchParams,
  options: WebsearchOptions,
  signal?: AbortSignal,
): Promise<SearchOutcome["results"]> {
  const provider = PROVIDERS[id];
  const apiKey = apiKeyFor(id, options);
  if (provider.requiresKey && !apiKey) {
    throw new WebsearchError(
      "missing-key",
      `${provider.envVar} is not set. Set ${provider.envVar} or choose another provider.`,
      { provider: id },
    );
  }
  const ctx: ProviderCtx = {
    fetchImpl: options.fetchImpl ?? fetch,
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    signal,
    provider: id,
    secret: apiKey,
    apiKey,
  };
  return provider.search(params, ctx);
}

function attemptError(id: ProviderId, error: unknown): ProviderAttempt {
  if (error instanceof WebsearchError) {
    return { provider: id, outcome: "error", kind: error.kind, detail: error.message };
  }
  return {
    provider: id,
    outcome: "error",
    kind: "server",
    detail: error instanceof Error ? error.message : String(error),
  };
}

/**
 * Run a websearch with selection semantics:
 * - per-call `provider` fixes one provider (missing key is a clear error);
 * - "random" picks uniformly among configured providers (single attempt);
 * - "fallback" tries keyed providers in FALLBACK_ORDER, then keyless exa,
 *   continuing past rate-limit/auth/server/network/parse/timeout errors and
 *   empty result sets; all-fail raises an aggregate error (no keys in it);
 * - false disables: throws a typed "disabled" error. The Pi tool turns that
 *   into a plain disabled message result (see tool.ts).
 */
export async function websearch(
  params: WebsearchParams,
  options: WebsearchOptions = {},
  signal?: AbortSignal,
): Promise<SearchOutcome> {
  if (!params.query?.trim()) {
    throw new WebsearchError("parse", "websearch query must not be empty");
  }
  if (params.provider !== undefined && !isProviderId(params.provider)) {
    throw new WebsearchError(
      "unknown-provider",
      `Unknown websearch provider "${String(params.provider)}". Valid providers: exa, tavily, firecrawl, parallel, tinyfish, brave.`,
    );
  }

  const attempts: ProviderAttempt[] = [];

  if (params.provider) {
    const results = await runProvider(params.provider, params, options, signal);
    attempts.push({ provider: params.provider, outcome: results.length ? "ok" : "empty" });
    return { provider: params.provider, results, attempts };
  }

  const selection = resolveSelection(options);

  if (selection === false) {
    throw new WebsearchError(
      "disabled",
      "Web search is disabled (selection is false). Set PI_WEBSEARCH_PROVIDER or websearch.provider in settings to re-enable it.",
    );
  }

  if (selection === "random") {
    const pool = configuredProviders(options);
    const rng = options.rng ?? Math.random;
    const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
    const id = pool[index] as ProviderId;
    const results = await runProvider(id, params, options, signal);
    attempts.push({ provider: id, outcome: results.length ? "ok" : "empty" });
    return { provider: id, results, attempts };
  }

  if (selection !== "fallback") {
    const results = await runProvider(selection, params, options, signal);
    attempts.push({ provider: selection, outcome: results.length ? "ok" : "empty" });
    return { provider: selection, results, attempts };
  }

  const env = envOf(options);
  const chain: ProviderId[] = [
    ...FALLBACK_ORDER.filter((id) => Boolean(apiKeyFor(id, options, env))),
    "exa",
  ];
  let lastProvider: ProviderId = "exa";
  for (const id of chain) {
    lastProvider = id;
    try {
      const results = await runProvider(id, params, options, signal);
      if (results.length) {
        attempts.push({ provider: id, outcome: "ok" });
        return { provider: id, results, attempts };
      }
      attempts.push({ provider: id, outcome: "empty" });
    } catch (error) {
      attempts.push(attemptError(id, error));
    }
  }

  const failures = attempts.filter((a) => a.outcome === "error");
  if (failures.length === attempts.length) {
    const detail = failures
      .map((a) => `${a.provider} (${a.kind}): ${a.detail ?? "failed"}`)
      .join("; ");
    throw new WebsearchError("all-failed", `All websearch providers failed: ${detail}`, {
      attempts,
    });
  }
  return { provider: lastProvider, results: [], attempts };
}
