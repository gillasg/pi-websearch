import { type SearchOutcome, type WebsearchOptions, type WebsearchParams } from "./types.js";
/**
 * Run a websearch with selection semantics:
 * - per-call `provider` fixes one provider (missing key is a clear error);
 * - "random" picks uniformly among configured providers (single attempt);
 * - "fallback" tries keyed providers in FALLBACK_ORDER, then keyless exa,
 *   continuing past rate-limit/auth/server/network/parse/timeout errors and
 *   empty result sets; all-fail raises an aggregate error (no keys in it);
 * - false disables: throws a typed "disabled" error. The Pi tool turns that
 *   into a plain disabled message result (see tool.ts).
 */
export declare function websearch(params: WebsearchParams, options?: WebsearchOptions, signal?: AbortSignal): Promise<SearchOutcome>;
