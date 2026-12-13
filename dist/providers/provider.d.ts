import type { HttpCtx } from "../http.js";
import type { ProviderId, SearchResult, WebsearchParams } from "../types.js";
export interface ProviderCtx extends HttpCtx {
    apiKey?: string;
}
export interface SearchProvider {
    id: ProviderId;
    name: string;
    envVar: string;
    /** Whether selection requires a key for this provider (exa is keyless-capable). */
    requiresKey: boolean;
    search(params: WebsearchParams, ctx: ProviderCtx): Promise<SearchResult[]>;
}
export declare const PROVIDER_ENV: Record<ProviderId, string>;
export declare function numResultsOr(params: WebsearchParams, fallback: number): number;
