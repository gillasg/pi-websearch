import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import { WebsearchError } from "./errors.js";
import { formatResults } from "./format.js";
import { websearch } from "./search.js";
import type {
  ProviderAttempt,
  ProviderId,
  SearchResult,
  WebsearchOptions,
} from "./types.js";

export const WEBSEARCH_PARAMS = Type.Object({
  query: Type.String({ description: "Websearch query" }),
  numResults: Type.Optional(
    Type.Number({ description: "Number of results (default 8)", minimum: 1, maximum: 20 }),
  ),
  type: Type.Optional(
    Type.Union([Type.Literal("auto"), Type.Literal("fast"), Type.Literal("deep")], {
      description: "Exa only: search type",
    }),
  ),
  livecrawl: Type.Optional(
    Type.Union([Type.Literal("fallback"), Type.Literal("preferred"), Type.Literal("always")], {
      description: "Exa only: livecrawl mode",
    }),
  ),
  provider: Type.Optional(
    Type.Union([
      Type.Literal("exa"),
      Type.Literal("tavily"),
      Type.Literal("firecrawl"),
      Type.Literal("parallel"),
      Type.Literal("tinyfish"),
      Type.Literal("brave"),
    ], { description: "Per-call provider override" }),
  ),
  maxChars: Type.Optional(
    Type.Number({ description: "Max characters of formatted output", minimum: 1 }),
  ),
});

export type WebsearchToolParams = Static<typeof WEBSEARCH_PARAMS>;

export interface WebsearchToolDetails {
  provider?: ProviderId;
  resultCount?: number;
  results?: SearchResult[];
  attempts?: ProviderAttempt[];
  error?: string;
}

/**
 * Build the Pi `websearch` tool definition. Plain object (no defineTool
 * runtime dependency): register it with pi.registerTool(), or pass it to
 * Pi's customTools/the Agent directly.
 *
 * Disabled behaviour: the tool stays registered; when selection resolves to
 * false, execute returns a plain "Web search is disabled" text result
 * (details.error = "disabled") instead of searching.
 */
export function createWebsearchTool(
  options: WebsearchOptions = {},
): ToolDefinition<typeof WEBSEARCH_PARAMS, WebsearchToolDetails> {
  return {
    name: "websearch",
    label: "Web Search",
    description:
      "Search the web for current information beyond the knowledge cutoff. Returns numbered markdown results with a provider footer.",
    promptSnippet: "Search the web for current information",
    promptGuidelines: [
      "Use websearch for current events, prices, releases, and any fact that may have changed since training.",
    ],
    parameters: WEBSEARCH_PARAMS,
    async execute(_toolCallId, params, signal) {
      try {
        const outcome = await websearch(params, options, signal ?? undefined);
        const text = formatResults(
          params.query,
          outcome,
          params.maxChars ?? options.defaultMaxChars,
        );
        return {
          content: [{ type: "text", text }],
          details: {
            provider: outcome.provider,
            resultCount: outcome.results.length,
            results: outcome.results,
            attempts: outcome.attempts,
          },
        };
      } catch (error) {
        const message =
          error instanceof WebsearchError
            ? error.message
            : error instanceof Error
              ? error.message
              : String(error);
        return {
          content: [{ type: "text", text: message }],
          details: {
            error: error instanceof WebsearchError ? error.kind : "server",
            ...(error instanceof WebsearchError && error.provider
              ? { provider: error.provider }
              : {}),
            ...(error instanceof WebsearchError && error.attempts
              ? { attempts: [...error.attempts] }
              : {}),
          },
        };
      }
    },
  };
}
