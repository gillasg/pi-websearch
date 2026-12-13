import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { createWebsearchExtension } from "../src/extension.js";
import { createWebsearchTool } from "../src/tool.js";
import { exaText, jsonResponse, makeFetch, mcpTextResponse } from "./helpers.js";

function textOf(result: { content: readonly unknown[] }): string {
  return result.content.map((c) => (c as { text?: string }).text ?? "").join("");
}

describe("websearch tool execute", () => {
  test("normalized markdown: linked title, snippet, provider footer, details", async () => {
    const { fetchImpl } = makeFetch(() =>
      mcpTextResponse(
        exaText([
          { url: "https://one.example", title: "One Title", content: "First snippet text." },
          { url: "https://two.example", title: "Two Title", content: "Second snippet text." },
        ]),
      ),
    );
    const tool = createWebsearchTool({ fetchImpl, env: {} });
    const result = await tool.execute("call-1", { query: "news today" }, undefined, undefined, undefined as never);
    const text = textOf(result);
    assert.match(text, /1\. \[One Title\]\(https:\/\/one\.example\)/);
    assert.match(text, /2\. \[Two Title\]\(https:\/\/two\.example\)/);
    assert.match(text, /First snippet text\./);
    assert.match(text, /Searched with exa · 2 results/);
    assert.equal(result.details?.provider, "exa");
    assert.equal(result.details?.resultCount, 2);
    assert.equal(result.details?.results?.[0]?.url, "https://one.example");
  });

  test("empty results produce explicit no-results text, not an error", async () => {
    const { fetchImpl } = makeFetch(() => mcpTextResponse(""));
    const tool = createWebsearchTool({ fetchImpl, env: {}, selection: "exa" });
    const result = await tool.execute("c", { query: "nothing matches this" }, undefined, undefined, undefined as never);
    const text = textOf(result);
    assert.match(text, /No search results found for "nothing matches this"/);
    assert.equal(result.details?.error, undefined);
    assert.equal(result.details?.resultCount, 0);
  });

  test("maxChars truncates at result boundaries and keeps the footer", async () => {
    const blocks = Array.from({ length: 5 }, (_, i) => ({
      url: `https://example-${i}.com/some/long/path/to/page-${i}`,
      title: `Result Number ${i}`,
      content: `Snippet ${i} with quite a lot of descriptive text to take up room in the output block.`,
    }));
    const { fetchImpl } = makeFetch(() => mcpTextResponse(exaText(blocks)));
    const tool = createWebsearchTool({ fetchImpl, env: {}, selection: "exa" });
    const result = await tool.execute(
      "c",
      { query: "q", maxChars: 260 },
      undefined,
      undefined,
      undefined as never,
    );
    const text = textOf(result);
    assert.ok(text.length <= 260, `length ${text.length} exceeds 260`);
    assert.match(text, /Searched with exa/);
    // No cut inside a markdown link target.
    assert.equal(/\(https?:\/\/[^\s)]*$/.test(text.trim()), false);
    assert.match(text, /1\. \[Result Number 0\]\(https:\/\/example-0\.com\/some\/long\/path\/to\/page-0\)/);
  });

  test("defaultMaxChars option applies when maxChars not passed", async () => {
    const { fetchImpl } = makeFetch(() =>
      mcpTextResponse(
        exaText([{ url: "https://long.example", title: "Long", content: "x".repeat(500) }]),
      ),
    );
    const tool = createWebsearchTool({ fetchImpl, env: {}, selection: "exa", defaultMaxChars: 140 });
    const result = await tool.execute("c", { query: "q" }, undefined, undefined, undefined as never);
    const text = textOf(result);
    assert.ok(text.length <= 140, `length ${text.length} exceeds 140`);
    assert.match(text, /\[Long\]\(https:\/\/long\.example\)/);
  });

  test("per-call provider override wins over selection", async () => {
    const { fetchImpl, calls } = makeFetch((call) =>
      call.url.includes("brave")
        ? jsonResponse({ web: { results: [{ title: "B", url: "https://b.example", description: "d" }] } })
        : mcpTextResponse(exaText([{ url: "https://e.example", title: "E" }])),
    );
    const tool = createWebsearchTool({
      fetchImpl,
      env: { BRAVE_API_KEY: "bk" },
      selection: "exa",
    });
    const result = await tool.execute(
      "c",
      { query: "q", provider: "brave" },
      undefined,
      undefined,
      undefined as never,
    );
    assert.equal(result.details?.provider, "brave");
    assert.ok(calls[0]!.url.includes("api.search.brave.com"));
  });

  test("unknown provider override returns a clear error result", async () => {
    const { fetchImpl, calls } = makeFetch(() => mcpTextResponse(""));
    const tool = createWebsearchTool({ fetchImpl, env: {} });
    const result = await tool.execute(
      "c",
      { query: "q", provider: "nope" as never },
      undefined,
      undefined,
      undefined as never,
    );
    assert.match(textOf(result), /Unknown websearch provider "nope"/);
    assert.equal(result.details?.error, "unknown-provider");
    assert.equal(calls.length, 0);
  });

  test("fixed provider missing key names the env var in the result", async () => {
    const { fetchImpl } = makeFetch(() => jsonResponse({ results: [] }));
    const tool = createWebsearchTool({ fetchImpl, env: {}, selection: "tavily" });
    const result = await tool.execute("c", { query: "q" }, undefined, undefined, undefined as never);
    assert.match(textOf(result), /TAVILY_API_KEY is not set/);
    assert.equal(result.details?.error, "missing-key");
  });

  test("disabled selection: tool stays registered but execute returns disabled message", async () => {
    const { fetchImpl, calls } = makeFetch(() => mcpTextResponse(""));
    const tool = createWebsearchTool({ fetchImpl, env: {}, selection: false });
    assert.equal(tool.name, "websearch");
    const result = await tool.execute("c", { query: "q" }, undefined, undefined, undefined as never);
    assert.match(textOf(result), /Web search is disabled/);
    assert.equal(result.details?.error, "disabled");
    assert.equal(calls.length, 0);
  });
});

describe("extension registration", () => {
  test("registers the websearch tool; pi.getSettings provider is honored", async () => {
    const { fetchImpl, calls } = makeFetch((call) =>
      call.url.includes("tavily")
        ? jsonResponse({ results: [{ title: "T", url: "https://t.example", content: "s" }] })
        : mcpTextResponse(exaText([{ url: "https://e.example", title: "E" }])),
    );
    let registered: { name: string; execute: (...args: never[]) => Promise<{ content: { text: string }[]; details?: { provider?: string } }> } | undefined;
    const fakePi = {
      registerTool(tool: never) {
        registered = tool;
      },
      getSettings: () => ({ websearch: { provider: "tavily" } }),
    };
    const factory = createWebsearchExtension({
      fetchImpl,
      env: { TAVILY_API_KEY: "tk" },
    });
    factory(fakePi as never);
    assert.ok(registered);
    assert.equal(registered!.name, "websearch");
    const result = await registered!.execute(
      "c" as never,
      { query: "q" } as never,
      undefined as never,
      undefined as never,
      undefined as never,
    );
    assert.equal(result.details?.provider, "tavily");
    assert.ok(calls[0]!.url.includes("tavily"));
  });

  test("falls back to settings.json file when pi.getSettings has no websearch key", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pi-websearch-ext-"));
    const settingsPath = join(dir, "settings.json");
    writeFileSync(settingsPath, JSON.stringify({ websearch: { provider: "brave" } }));
    const { fetchImpl, calls } = makeFetch(() =>
      jsonResponse({ web: { results: [{ title: "B", url: "https://b.example", description: "d" }] } }),
    );
    let registered: { name: string; execute: (...args: never[]) => Promise<{ details?: { provider?: string } }> } | undefined;
    const fakePi = {
      registerTool(tool: never) {
        registered = tool;
      },
      getSettings: () => ({}),
    };
    createWebsearchExtension({ fetchImpl, env: { BRAVE_API_KEY: "bk" }, settingsPath })(fakePi as never);
    const result = await registered!.execute(
      "c" as never,
      { query: "q" } as never,
      undefined as never,
      undefined as never,
      undefined as never,
    );
    assert.equal(result!.details?.provider, "brave");
    assert.ok(calls[0]!.url.includes("brave"));
  });
});
