import { parseJsonText, postText } from "../http.js";
import { numResultsOr } from "./provider.js";
// REST endpoint specified for this package: POST https://api.firecrawl.dev/v1/search
// with Bearer auth. (OpenCode instead calls the Firecrawl MCP at
// https://mcp.firecrawl.dev/v2/mcp with tool "firecrawl_search"; the response
// item shape {url, title, description} under data.web is the same, and the
// parser below also accepts that MCP text shape if it is ever returned.)
export const FIRECRAWL_ENDPOINT = "https://api.firecrawl.dev/v1/search";
function itemsFrom(parsed) {
    if (!parsed || typeof parsed !== "object")
        return [];
    const root = parsed;
    const data = root.data;
    const candidates = [
        data?.web,
        data?.results,
        root.web,
        root.results,
        Array.isArray(data) ? data : undefined,
    ];
    for (const candidate of candidates) {
        if (Array.isArray(candidate))
            return candidate;
    }
    return [];
}
export const firecrawlProvider = {
    id: "firecrawl",
    name: "Firecrawl",
    envVar: "FIRECRAWL_API_KEY",
    requiresKey: true,
    async search(params, ctx) {
        const body = await postText(ctx, "Firecrawl web search", FIRECRAWL_ENDPOINT, { query: params.query, limit: numResultsOr(params, 8) }, ctx.apiKey ? { Authorization: `Bearer ${ctx.apiKey}` } : {});
        const parsed = parseJsonText(body, ctx, "Firecrawl web search");
        return itemsFrom(parsed)
            .filter((item) => typeof item?.url === "string")
            .map((item) => {
            const snippet = item.description ?? item.content ?? item.snippet ?? undefined;
            return {
                url: item.url,
                ...(item.title ? { title: item.title } : {}),
                ...(snippet ? { snippet } : {}),
            };
        });
    },
};
