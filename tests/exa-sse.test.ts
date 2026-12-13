import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { extractMcpResult } from "../src/mcp.js";
import { parseExaResults } from "../src/providers/exa.js";
import { websearch } from "../src/search.js";
import { exaText, makeFetch } from "./helpers.js";

function rpcResult(text: string): string {
  return JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    result: { content: [{ type: "text", text }] },
  });
}

const TEXT = exaText([
  { url: "https://sse.example/1", title: "SSE One", content: "First snippet." },
  { url: "https://sse.example/2", title: "SSE Two", content: "Second snippet." },
]);

describe("MCP response extraction", () => {
  test("plain JSON body", () => {
    const extracted = extractMcpResult(rpcResult(TEXT));
    assert.ok(extracted && "result" in extracted);
  });

  test("SSE data: lines, notification skipped", () => {
    const body = [
      `event: message`,
      `data: ${JSON.stringify({ jsonrpc: "2.0", method: "notifications/progress", params: {} })}`,
      ``,
      `event: message`,
      `data: ${rpcResult(TEXT)}`,
      ``,
    ].join("\n");
    const extracted = extractMcpResult(body);
    assert.ok(extracted && "result" in extracted);
  });

  test("bare data: line at EOF without trailing blank line", () => {
    const body = `event: message\ndata: ${rpcResult(TEXT)}`;
    const extracted = extractMcpResult(body);
    assert.ok(extracted && "result" in extracted);
  });

  test("garbage body yields undefined", () => {
    assert.equal(extractMcpResult("not json at all"), undefined);
    assert.equal(extractMcpResult(""), undefined);
  });

  test("RPC error surfaces as error", () => {
    const extracted = extractMcpResult(
      JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32000, message: "boom" } }),
    );
    assert.ok(extracted && "error" in extracted);
    if (extracted && "error" in extracted) assert.equal(extracted.error.message, "boom");
  });
});

describe("exa provider over SSE", () => {
  test("SSE response parsed end-to-end", async () => {
    const sse = `event: message\ndata: ${rpcResult(TEXT)}\n\n`;
    const { fetchImpl } = makeFetch(
      () =>
        new Response(sse, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        }),
    );
    const outcome = await websearch({ query: "sse q" }, { fetchImpl, env: {} });
    assert.deepEqual(
      outcome.results.map((r) => r.url),
      ["https://sse.example/1", "https://sse.example/2"],
    );
  });

  test("chunked stream splitting mid-line and mid-JSON reassembles", async () => {
    const sse = `event: message\ndata: ${rpcResult(TEXT)}\n\n`;
    const bytes = new TextEncoder().encode(sse);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Awkward splits: inside the event name, inside "data:", inside JSON strings.
        const cuts = [3, 17, 40, 41, 90, 200, 400, bytes.byteLength - 5];
        let prev = 0;
        for (const cut of cuts) {
          if (cut > prev && cut < bytes.byteLength) {
            controller.enqueue(bytes.slice(prev, cut));
            prev = cut;
          }
        }
        controller.enqueue(bytes.slice(prev));
        controller.close();
      },
    });
    const { fetchImpl } = makeFetch(
      () =>
        new Response(stream, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        }),
    );
    const outcome = await websearch({ query: "chunked q" }, { fetchImpl, env: {} });
    assert.equal(outcome.results.length, 2);
    assert.equal(outcome.results[0]?.title, "SSE One");
  });

  test("partial trailing event after a complete response is ignored", async () => {
    const sse = `data: ${rpcResult(TEXT)}\n\ndata: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"cut off`;
    const { fetchImpl } = makeFetch(
      () =>
        new Response(sse, {
          status: 200,
          headers: { "content-type": "text/event-stream" },
        }),
    );
    const outcome = await websearch({ query: "partial q" }, { fetchImpl, env: {} });
    assert.equal(outcome.results.length, 2);
  });
});

describe("parseExaResults", () => {
  test("markdown rule inside a snippet is not a hit separator", () => {
    const text = [
      "Title: One",
      "URL: https://one.example",
      "Published: N/A",
      "Highlights:\nIntro text.",
      "",
      "---",
      "",
      "More of the same snippet.",
      "",
      "--- block continues",
      "",
      "---",
      "",
      "Title: Two",
      "URL: https://two.example",
      "Published: N/A",
      "Highlights:\nSecond snippet.",
    ].join("\n");
    const results = parseExaResults(text);
    assert.equal(results.length, 2);
    assert.match(results[0]?.snippet ?? "", /More of the same snippet\./);
    assert.equal(results[1]?.url, "https://two.example");
  });

  test("N/A title and missing highlights degrade cleanly", () => {
    const results = parseExaResults("Title: N/A\nURL: https://bare.example\nPublished: N/A");
    assert.deepEqual(results, [{ url: "https://bare.example" }]);
  });
});
