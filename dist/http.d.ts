import type { ProviderId } from "./types.js";
export declare const MAX_RESPONSE_BYTES: number;
export declare const DEFAULT_TIMEOUT_MS = 30000;
export interface HttpCtx {
    fetchImpl: typeof fetch;
    timeoutMs: number;
    signal?: AbortSignal;
    provider?: ProviderId;
    /** Secret to scrub from error text. Never logged. */
    secret?: string;
}
/** fetch with an AbortController timeout, combined with the caller's signal when given. */
export declare function fetchWithTimeout(ctx: HttpCtx, url: string, init: RequestInit): Promise<Response>;
/**
 * Read a response body as text. Reads streamed bodies chunk by chunk so
 * chunked SSE arrives reassembled; enforces MAX_RESPONSE_BYTES.
 */
export declare function readBodyText(response: Response, provider?: ProviderId): Promise<string>;
/** Throw a typed error for a non-ok response, using a short scrubbed body snippet. */
export declare function throwForStatus(status: number, bodyText: string, ctx: HttpCtx, label: string): never;
export declare function postText(ctx: HttpCtx, label: string, url: string, body: unknown, headers: Record<string, string>): Promise<string>;
export declare function getText(ctx: HttpCtx, label: string, url: string, headers: Record<string, string>): Promise<string>;
export declare function parseJsonText<T>(text: string, ctx: HttpCtx, label: string): T;
