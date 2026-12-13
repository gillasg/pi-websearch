import { callMcpTool } from "../mcp.js";
// Endpoint/tool/args/output match OpenCode's
// packages/core/src/plugin/websearch/parallel.ts: MCP POST
// https://search.parallel.ai/mcp, tool "web_search" with
// {objective, search_queries}, results in structuredContent.results with
// {url, title, publish_date, excerpts[]}, Bearer auth when keyed.
export const PARALLEL_ENDPOINT = "https://search.parallel.ai/mcp";
function itemsFromStructured(structured) {
    if (!structured || typeof structured !== "object")
        return [];
    const results = structured.results;
    return Array.isArray(results) ? results : [];
}
export const parallelProvider = {
    id: "parallel",
    name: "Parallel",
    envVar: "PARALLEL_API_KEY",
    requiresKey: true,
    async search(params, ctx) {
        const { text, structured } = await callMcpTool(ctx, PARALLEL_ENDPOINT, "web_search", { objective: params.query, search_queries: [params.query] }, ctx.apiKey ? { Authorization: `Bearer ${ctx.apiKey}` } : {});
        let items = itemsFromStructured(structured);
        if (items.length === 0 && text.trim()) {
            try {
                items = itemsFromStructured(JSON.parse(text));
            }
            catch {
                items = [];
            }
        }
        return items
            .filter((item) => typeof item?.url === "string")
            .map((item) => ({
            url: item.url,
            ...(item.title ? { title: item.title } : {}),
            ...(item.excerpts?.length ? { snippet: item.excerpts.join("\n\n") } : {}),
        }));
    },
};
