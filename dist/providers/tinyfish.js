import { WebsearchError } from "../errors.js";
import { fetchWithTimeout, readBodyText } from "../http.js";
import { callMcpTool } from "../mcp.js";
// Endpoint/tool/headers match OpenCode's
// packages/core/src/plugin/websearch/tinyfish.ts: MCP POST
// https://agent.tinyfish.ai/mcp, tool "search" with {query}, X-API-Key when
// keyed (keyless sends X-TinyFish-Access-Mode: keyless). Keyed requests are
// rejected without the Mcp-Session-Id returned by `initialize`, so keyed
// calls run the initialize handshake first, exactly as OpenCode does.
export const TINYFISH_ENDPOINT = "https://agent.tinyfish.ai/mcp";
function sessionIdFrom(response) {
    const headers = response.headers;
    const fromGet = typeof headers.get === "function"
        ? headers.get.call(headers, "mcp-session-id")
        : null;
    if (fromGet)
        return fromGet;
    const direct = headers["mcp-session-id"] ?? headers["Mcp-Session-Id"];
    return typeof direct === "string" && direct ? direct : undefined;
}
async function initializeSession(ctx, headers) {
    const initResp = await fetchWithTimeout(ctx, TINYFISH_ENDPOINT, {
        method: "POST",
        headers: {
            accept: "application/json, text/event-stream",
            "content-type": "application/json",
            ...headers,
        },
        body: JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: {
                protocolVersion: "2025-06-18",
                capabilities: {},
                clientInfo: { name: "pi-websearch", version: "0.1.0" },
            },
        }),
    });
    await readBodyText(initResp, ctx.provider);
    if (!initResp.ok) {
        throw new WebsearchError("server", `TinyFish initialize failed (HTTP ${initResp.status})`, {
            provider: ctx.provider,
            status: initResp.status,
        });
    }
    const session = sessionIdFrom(initResp);
    if (!session) {
        throw new WebsearchError("server", "TinyFish initialize did not return an Mcp-Session-Id header", {
            provider: ctx.provider,
        });
    }
    await fetchWithTimeout(ctx, TINYFISH_ENDPOINT, {
        method: "POST",
        headers: {
            accept: "application/json, text/event-stream",
            "content-type": "application/json",
            ...headers,
            "Mcp-Session-Id": session,
        },
        body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    });
    return session;
}
export const tinyfishProvider = {
    id: "tinyfish",
    name: "TinyFish",
    envVar: "TINYFISH_API_KEY",
    requiresKey: true,
    async search(params, ctx) {
        const headers = ctx.apiKey
            ? { "X-API-Key": ctx.apiKey }
            : { "X-TinyFish-Access-Mode": "keyless" };
        const callHeaders = ctx.apiKey
            ? { ...headers, "Mcp-Session-Id": await initializeSession(ctx, headers) }
            : headers;
        const { text } = await callMcpTool(ctx, TINYFISH_ENDPOINT, "search", { query: params.query }, callHeaders);
        let parsed = {};
        try {
            parsed = JSON.parse(text);
        }
        catch {
            throw new WebsearchError("parse", "TinyFish web search returned unreadable JSON", {
                provider: ctx.provider,
            });
        }
        const results = Array.isArray(parsed.results) ? parsed.results : [];
        return results
            .filter((item) => typeof item?.url === "string")
            .map((item) => ({
            url: item.url,
            ...(item.title ? { title: item.title } : {}),
            ...(item.snippet ? { snippet: item.snippet } : {}),
        }));
    },
};
