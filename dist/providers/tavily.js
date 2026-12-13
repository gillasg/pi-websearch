import { parseJsonText, postText } from "../http.js";
import { numResultsOr } from "./provider.js";
// Endpoint/body/headers match OpenCode's
// packages/core/src/plugin/websearch/tavily.ts: POST https://api.tavily.com/search
// with search_depth "basic", chunks_per_source 3, max_results, Bearer auth
// when keyed and X-Tavily-Access-Mode: keyless otherwise (selection only
// routes here keyed by default).
export const TAVILY_ENDPOINT = "https://api.tavily.com/search";
export const tavilyProvider = {
    id: "tavily",
    name: "Tavily",
    envVar: "TAVILY_API_KEY",
    requiresKey: true,
    async search(params, ctx) {
        const body = await postText(ctx, "Tavily web search", TAVILY_ENDPOINT, {
            query: params.query,
            search_depth: "basic",
            chunks_per_source: 3,
            max_results: numResultsOr(params, 8),
        }, {
            accept: "application/json",
            "X-Client-Name": "pi-websearch",
            ...(ctx.apiKey
                ? { Authorization: `Bearer ${ctx.apiKey}` }
                : { "X-Tavily-Access-Mode": "keyless" }),
        });
        const parsed = parseJsonText(body, ctx, "Tavily web search");
        const results = Array.isArray(parsed.results) ? parsed.results : [];
        return results
            .filter((item) => typeof item?.url === "string")
            .map((item) => ({
            url: item.url,
            ...(item.title ? { title: item.title } : {}),
            ...(item.content ? { snippet: item.content } : {}),
        }));
    },
};
