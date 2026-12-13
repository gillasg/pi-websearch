# pi-websearch

Tiny zero-bloat MIT Pi extension: one `websearch` tool, six providers
(Exa default/keyless, Tavily, Firecrawl, Parallel, TinyFish, Brave),
plain native `fetch`, no heavy SDK deps. Author: Angad Gill.

## Layout

- `src/index.ts` — default Pi extension export + named Pi exports.
- `src/extension.ts` — `createWebsearchExtension(options?)` (InlineExtension factory).
- `src/tool.ts` — `createWebsearchTool(options?)`, TypeBox params, markdown result text.
- `src/library.ts` — Pi/TypeBox-free entry (`pi-websearch/library`): `websearch()` for direct import (e.g. Graft).
- `src/search.ts` — selection execution: fixed / random / fallback chain / disabled.
- `src/selection.ts` — precedence: option > `PI_WEBSEARCH_PROVIDER` env > settings `websearch.provider` > `fallback`.
- `src/settings.ts` — `~/.pi/agent/settings.json` reader (silent when missing).
- `src/mcp.ts` — MCP streamable-HTTP `tools/call` client; plain-JSON + SSE extraction (chunked/partial tolerant).
- `src/http.ts` — fetch timeout (AbortController), bounded body read, typed status errors.
- `src/errors.ts` — `WebsearchError` kinds: rate-limit/auth/server/network/parse/timeout/missing-key/unknown-provider/disabled/all-failed.
- `src/format.ts` — numbered markdown output + clean `maxChars` truncation.
- `src/providers/{exa,tavily,firecrawl,parallel,tinyfish,brave,registry,provider}.ts` — one file per provider.
- `tests/` — node:test suites, mocked fetch everywhere, zero live keys.

## Rules for agents

- Peer deps only for host-provided packages (`@earendil-works/pi-coding-agent`, `typebox`, `"*"`); never add them to `dependencies`.
- Match OpenCode provider schemas (`anomalyco/opencode` `packages/core/src/plugin/websearch/*.ts`): exa/parallel/tinyfish are MCP, tavily is REST. Firecrawl deliberately uses REST `/v1/search` (documented divergence); Brave follows Brave's published API docs.
- Keys only from env or injected options. Never log keys; scrub them from error text.
- Selection defaults to `fallback`: tavily, firecrawl, parallel, tinyfish, brave (keyed only), then keyless exa. Disabled (`false`/`disabled`) keeps the tool registered; execute returns a disabled message.
- Tests must stay offline/mocked. One optional keyless Exa live smoke is allowed in manual runs only — never in `npm test`.
- Keep files small and single-purpose. No AI attribution anywhere.
- `npm run build && npm test` must pass before committing. Do not push without maintainer review.
