import { type ProviderId, type Selection, type WebsearchOptions } from "./types.js";
export declare function isProviderId(value: unknown): value is ProviderId;
export declare function normalizeSelection(value: unknown): Selection | undefined;
export declare function envOf(options: WebsearchOptions): Record<string, string | undefined>;
export declare function apiKeyFor(id: ProviderId, options: WebsearchOptions, env?: Record<string, string | undefined>): string | undefined;
/**
 * Resolve selection: explicit option > PI_WEBSEARCH_PROVIDER env >
 * settings websearch.provider > "fallback".
 */
export declare function resolveSelection(options?: WebsearchOptions): Selection;
/** Providers usable right now: keyed ones with a key present, plus keyless exa. */
export declare function configuredProviders(options?: WebsearchOptions): ProviderId[];
export declare function providerEnvVar(id: ProviderId): string;
export declare function providerName(id: ProviderId): string;
