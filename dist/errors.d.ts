import type { ProviderAttempt, ProviderId } from "./types.js";
export type WebsearchErrorKind = "rate-limit" | "auth" | "server" | "network" | "parse" | "timeout" | "missing-key" | "unknown-provider" | "disabled" | "all-failed";
export declare class WebsearchError extends Error {
    readonly kind: WebsearchErrorKind;
    readonly provider?: ProviderId;
    readonly status?: number;
    readonly attempts?: readonly ProviderAttempt[];
    constructor(kind: WebsearchErrorKind, message: string, opts?: {
        provider?: ProviderId;
        status?: number;
        attempts?: readonly ProviderAttempt[];
    });
}
/** Map an HTTP status to an error kind. 402/432 are quota stops in OpenCode's failover rules. */
export declare function classifyStatus(status: number): WebsearchErrorKind;
export declare function isRateLimitText(text: string): boolean;
/** Remove a secret from text that may end up in an error message. */
export declare function scrubSecret(text: string, secret?: string): string;
