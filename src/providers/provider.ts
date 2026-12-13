import type { HttpCtx } from "../http.js";
import type { ProviderId, SearchResult, WebsearchParams } from "../types.js";

export interface ProviderCtx extends HttpCtx {
  apiKey?: string;
}

export interface SearchProvider {
  id: ProviderId;
  name: string;
  envVar: string;
  /** Whether selection requires a key for this provider (exa is keyless-capable). */
  requiresKey: boolean;
  search(params: WebsearchParams, ctx: ProviderCtx): Promise<SearchResult[]>;
}

export const PROVIDER_ENV: Record<ProviderId, string> = {
  exa: "EXA_API_KEY",
  tavily: "TAVILY_API_KEY",
  firecrawl: "FIRECRAWL_API_KEY",
  parallel: "PARALLEL_API_KEY",
  tinyfish: "TINYFISH_API_KEY",
  brave: "BRAVE_API_KEY",
};

export function numResultsOr(params: WebsearchParams, fallback: number): number {
  const n = params.numResults;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}
