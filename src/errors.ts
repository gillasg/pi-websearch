import type { ProviderAttempt, ProviderId } from "./types.js";

export type WebsearchErrorKind =
  | "rate-limit"
  | "auth"
  | "server"
  | "network"
  | "parse"
  | "timeout"
  | "missing-key"
  | "unknown-provider"
  | "disabled"
  | "all-failed";

export class WebsearchError extends Error {
  readonly kind: WebsearchErrorKind;
  readonly provider?: ProviderId;
  readonly status?: number;
  readonly attempts?: readonly ProviderAttempt[];

  constructor(
    kind: WebsearchErrorKind,
    message: string,
    opts: { provider?: ProviderId; status?: number; attempts?: readonly ProviderAttempt[] } = {},
  ) {
    super(message);
    this.name = "WebsearchError";
    this.kind = kind;
    this.provider = opts.provider;
    this.status = opts.status;
    this.attempts = opts.attempts;
  }
}

/** Map an HTTP status to an error kind. 402/432 are quota stops in OpenCode's failover rules. */
export function classifyStatus(status: number): WebsearchErrorKind {
  if (status === 429 || status === 402 || status === 432) return "rate-limit";
  if (status === 401 || status === 403) return "auth";
  return "server";
}

export function isRateLimitText(text: string): boolean {
  return /rate.?limit|too many requests|quota (exceeded|reached)|exceeded .{0,40}(limit|quota)|free mcp rate/i.test(
    text,
  );
}

/** Remove a secret from text that may end up in an error message. */
export function scrubSecret(text: string, secret?: string): string {
  if (!secret) return text;
  return text.split(secret).join("[redacted]");
}
