import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { PROVIDERS } from "../src/providers/registry.js";
import { websearch } from "../src/search.js";
import { exaText, jsonResponse, makeFetch, mcpResultResponse, mcpTextResponse } from "./helpers.js";

describe("exa provider", () => {
  test("keyless request shape + text normalization", async () => {
    const { fetchImpl, calls } = makeFetch(() =>
      mcpTextResponse(
        exaText([
          { url: "https://a.example/1", title: "First", published: "2026-01-02", content: "Snippet one." },
          { url: "https://b.example/2", content: "Snippet two." },
        ]),
      ),
    );
    const outcome = await websearch({ query: "hello world" }, { fetchImpl, env: {} });
    assert.equal(outcome.provider, "exa");
    assert.deepEqual(outcome.results, [
      { url: "https://a.example/1", title: "First", snippet: "Snippet one." },
      { url: "https://b.example/2", snippet: "Snippet two." },
    ]);
    assert.equal(calls.length, 1);
    const call = calls[0]!;
    assert.equal(call.url, "https://mcp.exa.ai/mcp");
    assert.equal(call.method, "POST");
    assert.equal(call.headers["content-type"], "application/json");
    const body = call.body as { jsonrpc: string; id: number; method: string; params: { name: string; arguments: Record<string, unknown> } };
    assert.equal(body.jsonrpc, "2.0");
    assert.equal(body.method, "tools/call");
    assert.equal(body.params.name, "web_search_exa");
    assert.equal(body.params.arguments.query, "hello world");
    assert.equal(body.params.arguments.numResults, 8);
    assert.equal("type" in body.params.arguments, false);
    assert.equal("livecrawl" in body.params.arguments, false);
  });

  test("key goes in exaApiKey query param; type/livecrawl/numResults pass through", async () => {
    const { fetchImpl, calls } = makeFetch(() => mcpTextResponse(exaText([{ url: "https://x.example", title: "X" }])));
    await websearch(
      { query: "q", numResults: 3, type: "deep", livecrawl: "always", provider: "exa" },
      { fetchImpl, env: {}, apiKeys: { exa: "exa-secret-123" } },
    );
    const call = calls[0]!;
    assert.ok(call.url.startsWith("https://mcp.exa.ai/mcp?exaApiKey=exa-secret-123"), call.url);
    const args = (call.body as { params: { arguments: Record<string, unknown> } }).params.arguments;
    assert.equal(args.numResults, 3);
    assert.equal(args.type, "deep");
    assert.equal(args.livecrawl, "always");
  });
});

describe("tavily provider", () => {
  test("request shape, Bearer auth, normalization", async () => {
    const { fetchImpl, calls } = makeFetch(() =>
      jsonResponse({
        results: [
          { title: "T1", url: "https://t.example/1", content: "C1" },
          { title: "T2", url: "https://t.example/2", content: "C2" },
        ],
      }),
    );
    const outcome = await websearch(
      { query: "tavily q", numResults: 5 },
      { fetchImpl, env: { TAVILY_API_KEY: "tv-key" } },
    );
    assert.equal(outcome.provider, "tavily");
    assert.deepEqual(outcome.results[0], { url: "https://t.example/1", title: "T1", snippet: "C1" });
    const call = calls[0]!;
    assert.equal(call.url, "https://api.tavily.com/search");
    assert.equal(call.method, "POST");
    assert.equal(call.headers.authorization, "Bearer tv-key");
    const body = call.body as Record<string, unknown>;
    assert.equal(body.query, "tavily q");
    assert.equal(body.search_depth, "basic");
    assert.equal(body.chunks_per_source, 3);
    assert.equal(body.max_results, 5);
  });

  test("direct provider call without key sends keyless header", async () => {
    const { fetchImpl, calls } = makeFetch(() => jsonResponse({ results: [] }));
    await PROVIDERS.tavily.search({ query: "q" }, { fetchImpl, timeoutMs: 1000 });
    assert.equal(calls[0]!.headers["x-tavily-access-mode"], "keyless");
    assert.equal(calls[0]!.headers.authorization, undefined);
  });
});

describe("firecrawl provider (REST)", () => {
  test("request shape, Bearer auth, data.web normalization", async () => {
    const { fetchImpl, calls } = makeFetch(() =>
      jsonResponse({
        success: true,
        data: { web: [{ url: "https://f.example", title: "F", description: "Desc" }] },
      }),
    );
    const outcome = await websearch(
      { query: "fire q", numResults: 4 },
      { fetchImpl, env: { FIRECRAWL_API_KEY: "fc-key" } },
    );
    assert.equal(outcome.provider, "firecrawl");
    assert.deepEqual(outcome.results, [{ url: "https://f.example", title: "F", snippet: "Desc" }]);
    const call = calls[0]!;
    assert.equal(call.url, "https://api.firecrawl.dev/v1/search");
    assert.equal(call.headers.authorization, "Bearer fc-key");
    const body = call.body as Record<string, unknown>;
    assert.equal(body.query, "fire q");
    assert.equal(body.limit, 4);
  });
});

describe("parallel provider", () => {
  test("MCP shape, structuredContent normalization", async () => {
    const { fetchImpl, calls } = makeFetch(() =>
      mcpResultResponse({
        content: [{ type: "text", text: "ignored" }],
        structuredContent: {
          results: [
            { url: "https://p.example", title: "P", publish_date: "2026-01-01", excerpts: ["e1", "e2"] },
          ],
        },
      }),
    );
    const outcome = await websearch(
      { query: "parallel q" },
      { fetchImpl, env: { PARALLEL_API_KEY: "par-key" } },
    );
    assert.equal(outcome.provider, "parallel");
    assert.deepEqual(outcome.results, [
      { url: "https://p.example", title: "P", snippet: "e1\n\ne2" },
    ]);
    const call = calls[0]!;
    assert.equal(call.url, "https://search.parallel.ai/mcp");
    assert.equal(call.headers.authorization, "Bearer par-key");
    const body = call.body as { params: { name: string; arguments: Record<string, unknown> } };
    assert.equal(body.params.name, "web_search");
    assert.deepEqual(body.params.arguments, { objective: "parallel q", search_queries: ["parallel q"] });
  });
});

describe("tinyfish provider", () => {
  test("keyless: single call, keyless header, results parse", async () => {
    const { fetchImpl, calls } = makeFetch(() =>
      mcpTextResponse(JSON.stringify({ results: [{ url: "https://tf.example", title: "TF", snippet: "S" }] })),
    );
    const results = await PROVIDERS.tinyfish.search(
      { query: "tf q" },
      { fetchImpl, timeoutMs: 1000 },
    );
    assert.deepEqual(results, [{ url: "https://tf.example", title: "TF", snippet: "S" }]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]!.url, "https://agent.tinyfish.ai/mcp");
    assert.equal(calls[0]!.headers["x-tinyfish-access-mode"], "keyless");
  });

  test("keyed: initialize handshake then tools/call with Mcp-Session-Id", async () => {
    const { fetchImpl, calls } = makeFetch((call) => {
      const body = call.body as { method?: string; params?: { name?: string } };
      if (body.method === "initialize") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: {} }), {
          status: 200,
          headers: { "content-type": "application/json", "mcp-session-id": "sess-42" },
        });
      }
      if (body.method === "notifications/initialized") return new Response("", { status: 202 });
      return mcpTextResponse(JSON.stringify({ results: [{ url: "https://tf.example", title: "TF", snippet: "S" }] }));
    });
    const outcome = await websearch(
      { query: "tf q" },
      { fetchImpl, env: { TINYFISH_API_KEY: "tf-key" } },
    );
    assert.equal(outcome.provider, "tinyfish");
    assert.equal(calls.length, 3);
    const bodies = calls.map((c) => c.body as { method: string });
    assert.deepEqual(bodies.map((b) => b.method), ["initialize", "notifications/initialized", "tools/call"]);
    assert.equal(calls[0]!.headers["x-api-key"], "tf-key");
    assert.equal(calls[2]!.headers["mcp-session-id"], "sess-42");
    const init = calls[0]!.body as { params: { protocolVersion: string; clientInfo: { name: string } } };
    assert.equal(init.params.protocolVersion, "2025-06-18");
    assert.equal(init.params.clientInfo.name, "pi-websearch");
  });
});

describe("brave provider", () => {
  test("GET shape, X-Subscription-Token, web.results normalization", async () => {
    const { fetchImpl, calls } = makeFetch(() =>
      jsonResponse({
        web: { results: [{ title: "B", url: "https://brave.example", description: "B desc" }] },
      }),
    );
    const outcome = await websearch(
      { query: "brave q", numResults: 6 },
      { fetchImpl, env: { BRAVE_API_KEY: "brave-key" } },
    );
    assert.equal(outcome.provider, "brave");
    assert.deepEqual(outcome.results, [
      { url: "https://brave.example", title: "B", snippet: "B desc" },
    ]);
    const call = calls[0]!;
    assert.equal(call.method, "GET");
    const u = new URL(call.url);
    assert.equal(`${u.origin}${u.pathname}`, "https://api.search.brave.com/res/v1/web/search");
    assert.equal(u.searchParams.get("q"), "brave q");
    assert.equal(u.searchParams.get("count"), "6");
    assert.equal(call.headers["x-subscription-token"], "brave-key");
  });
});
