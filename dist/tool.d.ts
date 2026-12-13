import type { ToolDefinition } from "@earendil-works/pi-coding-agent";
import { Type, type Static } from "typebox";
import type { ProviderAttempt, ProviderId, SearchResult, WebsearchOptions } from "./types.js";
export declare const WEBSEARCH_PARAMS: Type.TObject<{
    query: Type.TString;
    numResults: Type.TOptional<Type.TNumber>;
    type: Type.TOptional<Type.TUnion<[Type.TLiteral<"auto">, Type.TLiteral<"fast">, Type.TLiteral<"deep">]>>;
    livecrawl: Type.TOptional<Type.TUnion<[Type.TLiteral<"fallback">, Type.TLiteral<"preferred">, Type.TLiteral<"always">]>>;
    provider: Type.TOptional<Type.TUnion<[Type.TLiteral<"exa">, Type.TLiteral<"tavily">, Type.TLiteral<"firecrawl">, Type.TLiteral<"parallel">, Type.TLiteral<"tinyfish">, Type.TLiteral<"brave">]>>;
    maxChars: Type.TOptional<Type.TNumber>;
}>;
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
export declare function createWebsearchTool(options?: WebsearchOptions): ToolDefinition<typeof WEBSEARCH_PARAMS, WebsearchToolDetails>;
