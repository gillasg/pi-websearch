import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { WebsearchError } from "../src/errors.js";
import { websearch } from "../src/search.js";
import { exaText, jsonResponse, makeFetch, mcpTextResponse } from "./helpers.js";

const EXA_OK = () => mcpTextResponse(exaText([{ url: "https://exa.example", title: "Exa", content: "S" }]));
const TAVILY_OK = () =>
  jsonResponse({ results: [{ title: "Tav", url: "https://tav.example", content: "S" }] });

function settingsFile(provider: string): string {
  const dir = mkdtempSync(join(tmpdir(), "pi-websearch-test-"));
  const path = join(dir, "settings.json");
  writeFileSync(path, JSON.stringify({ websearch: { provider } }));
  return path;
}

async function expectError(promise: Promise<unknown>): Promise<WebsearchError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof WebsearchError, `expected WebsearchError, got ${String(error)}`);
    return error;
  }
  assert.fail("expected rejection");
}

describe("fixed selection", () => {
  test("fixed tavily missing key names the env var and makes no call", async () => {
    const { fetchImpl, calls } = makeFetch(() => TAVILY_OK());
    const error = await expectError(
      websearch({ query: "q", provider: "tavily" }, { fetchImpl, env: {} }),
    );
    assert.equal(error.kind, "missing-key");
    assert.match(error.message, /TAVILY_API_KEY/);
    assert.equal(calls.length, 0);
  });

  test("unknown per-call provider is a clear error", async () => {
    const { fetchImpl, calls } = makeFetch(() => EXA_OK());
    const error = await expectError(
      websearch({ query: "q", provider: "duckduck" as never }, { fetchImpl, env: {} }),
    );
    assert.equal(error.kind, "unknown-provider");
    assert.match(error.message, /duckduck/);
    assert.equal(calls.length, 0);
  });

  test("fixed provider does not fall back on 429", async () => {
    const { fetchImpl, calls } = makeFetch(() => new Response("slow down", { status: 429 }));
    const error = await expectError(
      websearch({ query: "q", provider: "tavily" }, { fetchImpl, env: { TAVILY_API_KEY: "k" } }),
    );
    assert.equal(error.kind, "rate-limit");
    assert.equal(calls.length, 1);
  });
});

describe("random selection (seeded rng)", () => {
  test("rng 0 picks first configured provider (tavily before exa)", async () => {
    const { fetchImpl } = makeFetch((call) =>
      call.url.includes("tavily") ? TAVILY_OK() : EXA_OK(),
    );
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: { TAVILY_API_KEY: "k", BRAVE_API_KEY: "k" }, selection: "random", rng: () => 0 },
    );
    assert.equal(outcome.provider, "tavily");
  });

  test("rng near 1 picks exa (last in pool)", async () => {
    const { fetchImpl } = makeFetch((call) =>
      call.url.includes("tavily") ? TAVILY_OK() : EXA_OK(),
    );
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: { TAVILY_API_KEY: "k", BRAVE_API_KEY: "k" }, selection: "random", rng: () => 0.99 },
    );
    assert.equal(outcome.provider, "exa");
  });

  test("keyless pool is exa alone when no keys configured", async () => {
    const { fetchImpl, calls } = makeFetch(() => EXA_OK());
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: {}, selection: "random", rng: () => 0.5 },
    );
    assert.equal(outcome.provider, "exa");
    assert.equal(calls.length, 1);
    assert.ok(calls[0]!.url.includes("mcp.exa.ai"));
  });
});

describe("fallback selection", () => {
  test("chain order tavily -> firecrawl -> exa on 429 then 5xx", async () => {
    const { fetchImpl, calls } = makeFetch((call) => {
      if (call.url.includes("tavily")) return new Response("rate limited", { status: 429 });
      if (call.url.includes("firecrawl")) return new Response("upstream broke", { status: 502 });
      return EXA_OK();
    });
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: { TAVILY_API_KEY: "tk", FIRECRAWL_API_KEY: "fk" } },
    );
    assert.equal(outcome.provider, "exa");
    assert.deepEqual(
      calls.map((c) => (c.url.includes("tavily") ? "tavily" : c.url.includes("firecrawl") ? "firecrawl" : "exa")),
      ["tavily", "firecrawl", "exa"],
    );
    assert.deepEqual(
      outcome.attempts.map((a) => `${a.provider}:${a.outcome}:${a.kind ?? ""}`),
      ["tavily:error:rate-limit", "firecrawl:error:server", "exa:ok:"],
    );
  });

  test("empty results from a keyed provider fall through to exa", async () => {
    const { fetchImpl } = makeFetch((call) =>
      call.url.includes("tavily") ? jsonResponse({ results: [] }) : EXA_OK(),
    );
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: { TAVILY_API_KEY: "tk" } },
    );
    assert.equal(outcome.provider, "exa");
    assert.equal(outcome.attempts[0]?.outcome, "empty");
  });

  test("all providers failing aggregates attempts without leaking keys", async () => {
    const { fetchImpl } = makeFetch((call) => {
      if (call.url.includes("tavily")) return new Response("nope", { status: 429 });
      throw new Error("socket hang up");
    });
    const secret = "super-secret-tavily-key-12345";
    const error = await expectError(
      websearch({ query: "q" }, { fetchImpl, env: { TAVILY_API_KEY: secret } }),
    );
    assert.equal(error.kind, "all-failed");
    assert.match(error.message, /tavily \(rate-limit\)/);
    assert.match(error.message, /exa \(network\)/);
    assert.equal(error.message.includes(secret), false);
    assert.equal(error.attempts?.length, 2);
  });

  test("timeout on a keyed provider falls through to exa", async () => {
    const hanging = (async (_input: string | URL | Request, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("aborted", "AbortError"));
        });
      });
    }) as typeof fetch;
    const { fetchImpl, calls } = makeFetch((call) => EXA_OK());
    const combined = (async (input: string | URL | Request, init?: RequestInit) => {
      if (String(input).includes("tavily")) return hanging(input, init);
      return fetchImpl(input, init);
    }) as typeof fetch;
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl: combined, env: { TAVILY_API_KEY: "tk" }, timeoutMs: 30 },
    );
    assert.equal(outcome.provider, "exa");
    assert.equal(outcome.attempts[0]?.kind, "timeout");
    assert.equal(calls.length, 1);
  });
});

describe("disabled selection", () => {
  test("selection false throws disabled", async () => {
    const { fetchImpl, calls } = makeFetch(() => EXA_OK());
    const error = await expectError(
      websearch({ query: "q" }, { fetchImpl, env: {}, selection: false }),
    );
    assert.equal(error.kind, "disabled");
    assert.equal(calls.length, 0);
  });

  test("env false / disabled both disable", async () => {
    for (const value of ["false", "disabled"]) {
      const { fetchImpl } = makeFetch(() => EXA_OK());
      const error = await expectError(
        websearch({ query: "q" }, { fetchImpl, env: { PI_WEBSEARCH_PROVIDER: value } }),
      );
      assert.equal(error.kind, "disabled");
    }
  });

  test("per-call provider overrides disabled selection", async () => {
    const { fetchImpl } = makeFetch(() => EXA_OK());
    const outcome = await websearch(
      { query: "q", provider: "exa" },
      { fetchImpl, env: {}, selection: false },
    );
    assert.equal(outcome.provider, "exa");
  });
});

describe("selection precedence", () => {
  test("default is fallback: keyless env still reaches exa", async () => {
    const { fetchImpl } = makeFetch(() => EXA_OK());
    const outcome = await websearch({ query: "q" }, { fetchImpl, env: {}, settingsPath: "/nonexistent/settings.json" });
    assert.equal(outcome.provider, "exa");
  });

  test("settings file provider used when env unset", async () => {
    const { fetchImpl, calls } = makeFetch(() => TAVILY_OK());
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: { TAVILY_API_KEY: "tk" }, settingsPath: settingsFile("tavily") },
    );
    assert.equal(outcome.provider, "tavily");
    assert.ok(calls[0]!.url.includes("tavily"));
  });

  test("env beats settings file", async () => {
    const { fetchImpl, calls } = makeFetch((call) =>
      call.url.includes("tavily") ? TAVILY_OK() : EXA_OK(),
    );
    const outcome = await websearch(
      { query: "q" },
      {
        fetchImpl,
        env: { TAVILY_API_KEY: "tk", PI_WEBSEARCH_PROVIDER: "exa" },
        settingsPath: settingsFile("tavily"),
      },
    );
    assert.equal(outcome.provider, "exa");
    assert.equal(calls.length, 1);
    assert.ok(calls[0]!.url.includes("mcp.exa.ai"));
  });

  test("explicit option beats env", async () => {
    const { fetchImpl } = makeFetch(() =>
      jsonResponse({ web: { results: [{ title: "B", url: "https://b.example", description: "d" }] } }),
    );
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: { BRAVE_API_KEY: "bk", PI_WEBSEARCH_PROVIDER: "exa" }, selection: "brave" },
    );
    assert.equal(outcome.provider, "brave");
  });

  test("unknown env value is a clear unknown-provider error", async () => {
    const { fetchImpl } = makeFetch(() => EXA_OK());
    const error = await expectError(
      websearch({ query: "q" }, { fetchImpl, env: { PI_WEBSEARCH_PROVIDER: "bogus" } }),
    );
    assert.equal(error.kind, "unknown-provider");
    assert.match(error.message, /bogus/);
  });

  test("missing settings file is silent, falls back to exa chain", async () => {
    const { fetchImpl } = makeFetch(() => EXA_OK());
    const outcome = await websearch(
      { query: "q" },
      { fetchImpl, env: {}, settingsPath: "/nonexistent/definitely/missing.json" },
    );
    assert.equal(outcome.provider, "exa");
  });
});
