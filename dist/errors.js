export class WebsearchError extends Error {
    kind;
    provider;
    status;
    attempts;
    constructor(kind, message, opts = {}) {
        super(message);
        this.name = "WebsearchError";
        this.kind = kind;
        this.provider = opts.provider;
        this.status = opts.status;
        this.attempts = opts.attempts;
    }
}
/** Map an HTTP status to an error kind. 402/432 are quota stops in OpenCode's failover rules. */
export function classifyStatus(status) {
    if (status === 429 || status === 402 || status === 432)
        return "rate-limit";
    if (status === 401 || status === 403)
        return "auth";
    return "server";
}
export function isRateLimitText(text) {
    return /rate.?limit|too many requests|quota (exceeded|reached)|exceeded .{0,40}(limit|quota)|free mcp rate/i.test(text);
}
/** Remove a secret from text that may end up in an error message. */
export function scrubSecret(text, secret) {
    if (!secret)
        return text;
    return text.split(secret).join("[redacted]");
}
