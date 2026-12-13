import { WebsearchError } from "../errors.js";
import { getText, parseJsonText } from "../http.js";
import type { SearchResult } from "../types.js";
import { numResultsOr, type ProviderCtx, type SearchProvider } from "./provider.js";

// Schema source: Brave Search API documentation —
// GET https://api.search.brave.com/res/v1/web/search with `q` and `count`
// query parameters and an `X-Subscription-Token` request header; web hits
// are at `web.results[]` with {title, url, description} fields.
export const BRAVE_ENDPOINT = "https://api.search.brave.com/res/v1/web/search";

interface BraveResponse {
  web?: { results?: { title?: string; url?: string; description?: string }[] };
}

export const braveProvider: SearchProvider = {
  id: "brave",
  name: "Brave",
  envVar: "BRAVE_API_KEY",
  requiresKey: true,
  async search(params, ctx: ProviderCtx) {
    if (!ctx.apiKey) {
      throw new WebsearchError("missing-key", "BRAVE_API_KEY is not set", { provider: "brave" });
    }
    const url = new URL(BRAVE_ENDPOINT);
    url.searchParams.set("q", params.query);
    url.searchParams.set("count", String(numResultsOr(params, 8)));
    const body = await getText(ctx, "Brave web search", url.toString(), {
      "X-Subscription-Token": ctx.apiKey,
    });
    const parsed = parseJsonText<BraveResponse>(body, ctx, "Brave web search");
    const results = Array.isArray(parsed.web?.results) ? parsed.web.results : [];
    return results
      .filter((item) => typeof item?.url === "string")
      .map((item) => ({
        url: item.url as string,
        ...(item.title ? { title: item.title } : {}),
        ...(item.description ? { snippet: item.description } : {}),
      })) satisfies SearchResult[];
  },
};
