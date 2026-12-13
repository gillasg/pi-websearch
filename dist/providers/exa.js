import { callMcpTool } from "../mcp.js";
import { numResultsOr } from "./provider.js";
// Endpoint/tool/args match OpenCode's packages/core/src/plugin/websearch/exa.ts:
// POST https://mcp.exa.ai/mcp, tools/call "web_search_exa", optional API key
// carried as the `exaApiKey` query parameter. Keyless when no key is set.
export const EXA_ENDPOINT = "https://mcp.exa.ai/mcp";
/** A field's value, or undefined when Exa left it empty or "N/A". */
function exaField(block, pattern) {
    const value = block.match(pattern)?.[1]?.trim();
    return value && value !== "N/A" ? value : undefined;
}
function exaBlock(block) {
    const url = exaField(block, /^URL:\s*(.+)$/m);
    if (!url)
        return [];
    const title = exaField(block, /^Title:\s*(.+)$/m);
    const content = exaField(block, /^(?:Highlights|Text):\s*\n?([\s\S]*)$/m);
    return [{ url, ...(title ? { title } : {}), ...(content ? { snippet: content } : {}) }];
}
// Hits are separated by a rule, but a rule inside a hit's own text is not a
// separator, so split only where a Title follows it (same pattern as the
// proven parser in Graft's browser/packages/crawl/src/web-search.ts).
const EXA_HIT_BREAK = /\n\n---\n\n(?=Title: )/;
export function parseExaResults(text) {
    return text.split(EXA_HIT_BREAK).flatMap(exaBlock);
}
export const exaProvider = {
    id: "exa",
    name: "Exa",
    envVar: "EXA_API_KEY",
    requiresKey: false,
    async search(params, ctx) {
        const url = new URL(EXA_ENDPOINT);
        if (ctx.apiKey)
            url.searchParams.set("exaApiKey", ctx.apiKey);
        const { text } = await callMcpTool(ctx, url.toString(), "web_search_exa", {
            query: params.query,
            numResults: numResultsOr(params, 8),
            ...(params.type ? { type: params.type } : {}),
            ...(params.livecrawl ? { livecrawl: params.livecrawl } : {}),
        }, {});
        return parseExaResults(text);
    },
};
