# pi-websearch

A tiny, zero-bloat websearch tool extension for the Pi coding agent
(`@earendil-works/pi-coding-agent` 1.10.0). One `websearch` tool, six
providers, plain `fetch`, no heavy SDK dependencies.

Providers: **Exa** (default, keyless), **Tavily**, **Firecrawl**,
**Parallel**, **TinyFish**, and **Brave Search**.

Selection semantics mirror OpenCode's websearch prompt/provider model
(fixed provider, random, disabled), with a deterministic fallback chain
as the default:

1. keyed providers in a fixed order (tavily, firecrawl, parallel,
   tinyfish, brave), skipping any without a key;
2. keyless Exa as the last resort.

## Install (Pi users)

```bash
pi install npm:pi-websearch
```

That registers the `websearch` tool via the `pi.extensions` field in
`package.json`. For a local checkout instead:

```bash
git clone https://github.com/exomoon0/pi-websearch
cd pi-websearch
npm install
npm run build
pi -e ./dist/index.js   # quick test, or copy/symlink into ~/.pi/agent/extensions/
```

Runtime dependencies are just the host-provided packages Pi itself
supplies: `@earendil-works/pi-coding-agent` and `typebox` (declared as
peer dependencies with `"*"` ranges, per Pi's package rules). The
library entry (`pi-websearch/library`) needs neither at runtime.

## Configuration

API keys come from environment variables (or library options). Keys are
never logged and never appear in error messages.

| Provider  | Env var            | Endpoint                                      | Auth                                          |
|-----------|--------------------|-----------------------------------------------|-----------------------------------------------|
| exa       | `EXA_API_KEY` (optional) | `https://mcp.exa.ai/mcp` (MCP `web_search_exa`) | key as `exaApiKey` query param; works keyless |
| tavily    | `TAVILY_API_KEY`   | `https://api.tavily.com/search`               | `Authorization: Bearer <key>`                 |
| firecrawl | `FIRECRAWL_API_KEY`| `https://api.firecrawl.dev/v1/search`         | `Authorization: Bearer <key>`                 |
| parallel  | `PARALLEL_API_KEY` | `https://search.parallel.ai/mcp` (MCP `web_search`) | `Authorization: Bearer <key>`         |
| tinyfish  | `TINYFISH_API_KEY` | `https://agent.tinyfish.ai/mcp` (MCP `search`) | `X-API-Key: <key>` + MCP initialize handshake |
| brave     | `BRAVE_API_KEY`    | `https://api.search.brave.com/res/v1/web/search` | `X-Subscription-Token: <key>`              |

Provider request/response shapes replicate OpenCode's
`packages/core/src/plugin/websearch/{exa,tavily,firecrawl,parallel,tinyfish}.ts`
(MCP over streamable HTTP for exa/parallel/tinyfish, REST for tavily),
with two deliberate notes:

- **Firecrawl** uses the REST `/v1/search` endpoint above; OpenCode calls
  the Firecrawl MCP (`mcp.firecrawl.dev/v2/mcp`). The response item shape
  (`data.web[]` with `url`/`title`/`description`) is the same.
- **Brave** is not in OpenCode. Its schema follows the Brave Search API
  documentation: `GET /res/v1/web/search` with `q`/`count` params and an
  `X-Subscription-Token` header; hits at `web.results[]`
  (`title`/`url`/`description`).

### Choosing the provider

Selection precedence (highest first):

1. Library option `selection` (or per-call `provider` tool param for that
   call only).
2. `PI_WEBSEARCH_PROVIDER` environment variable.
3. `websearch.provider` in `~/.pi/agent/settings.json`:

```json
{
  "websearch": { "provider": "fallback" }
}
```

4. Default: `fallback`.

In Pi, the extension first tries Pi's `ExtensionAPI.getSettings()`
(Pi 1.10.0), then falls back to reading `~/.pi/agent/settings.json`
directly (silently, if missing).

Selection values:

| Value                  | Behaviour |
|------------------------|-----------|
| `exa` / `tavily` / `firecrawl` / `parallel` / `tinyfish` / `brave` | Fixed provider. Missing key fails with a clear error naming the env var. No fallthrough. |
| `random`               | Uniform pick among configured providers (keyed ones with a key present + keyless exa). Single attempt. |
| `fallback` (default)   | Deterministic chain: tavily, firecrawl, parallel, tinyfish, brave (configured ones only), then keyless exa. Rate-limit, auth, 5xx, network, parse, timeout, and empty results move to the next provider. All-fail returns an aggregate error listing attempts (no keys). |
| `false` / `disabled`   | Disabled. The tool stays registered, but calling it returns a plain "Web search is disabled" message and makes no request. A per-call `provider` still works. |

## Tool parameters

`websearch` tool:

| Param       | Type   | Notes |
|-------------|--------|-------|
| `query`     | string | Required. |
| `numResults`| number | Default 8, max 20. Maps to exa `numResults`, tavily `max_results`, firecrawl `limit`, brave `count`. Parallel and TinyFish ignore it (their APIs in OpenCode take no count). |
| `type`      | `auto`\|`fast`\|`deep` | Exa only; not sent elsewhere. |
| `livecrawl` | `fallback`\|`preferred`\|`always` | Exa only; not sent elsewhere. |
| `provider`  | provider id | Per-call override. Unknown ids are a clear error. |
| `maxChars`  | number | Caps formatted output, truncating at whole-result boundaries when possible. |

Output is numbered markdown with linked titles, snippets, and a footer
naming the provider and result count, e.g. `Searched with exa · 3 results`.
Empty result sets return an explicit "No search results found" text.

Per-request timeouts default to 30s (`timeoutMs` option). Errors are
typed (`rate-limit`, `auth`, `server`, `network`, `parse`, `timeout`,
`missing-key`, `unknown-provider`, `disabled`, `all-failed`) so fallback
logic and callers can react without string matching.

## Library usage (e.g. from Graft)

```ts
import { websearch } from "pi-websearch/library";
// or, inside Pi: import { createWebsearchExtension, createWebsearchTool } from "pi-websearch";

const outcome = await websearch(
  { query: "latest Pi release notes", numResults: 5 },
  {
    selection: "fallback",        // or "random", "exa", false, ...
    apiKeys: { tavily: "..." },   // optional; env vars are the default source
    timeoutMs: 15_000,
    // fetchImpl, rng, env, settingsPath also injectable (used by the tests)
  },
);
// outcome: { provider: "exa", results: [{ title, url, snippet }], attempts: [...] }
```

`createWebsearchTool(options)` returns a plain Pi tool definition;
`createWebsearchExtension(options)` returns a Pi `InlineExtension`
factory. The package's default export is the extension factory.

## Development

```bash
npm install
npm run build   # tsc -> dist/
npm test        # compiles tests to dist-test/ and runs node --test (all mocked fetch, no live keys)
```

## License

MIT. Copyright (c) 2026 Angad Gill. See [LICENSE](./LICENSE).

Provider client shapes are adapted from OpenCode's websearch plugins
(MIT, anomalyco/opencode); the Exa hit parser follows the proven pattern
in Graft's `browser/packages/crawl/src/web-search.ts`.
