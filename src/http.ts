import { classifyStatus, WebsearchError } from "./errors.js";
import type { ProviderId } from "./types.js";

export const MAX_RESPONSE_BYTES = 256 * 1024;
export const DEFAULT_TIMEOUT_MS = 30_000;

export interface HttpCtx {
  fetchImpl: typeof fetch;
  timeoutMs: number;
  signal?: AbortSignal;
  provider?: ProviderId;
  /** Secret to scrub from error text. Never logged. */
  secret?: string;
}

function scrub(text: string, secret?: string): string {
  return secret ? text.split(secret).join("[redacted]") : text;
}

/** fetch with an AbortController timeout, combined with the caller's signal when given. */
export async function fetchWithTimeout(
  ctx: HttpCtx,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, ctx.timeoutMs);
  const onCallerAbort = () => controller.abort();
  if (ctx.signal) {
    if (ctx.signal.aborted) controller.abort();
    else ctx.signal.addEventListener("abort", onCallerAbort, { once: true });
  }
  try {
    return await ctx.fetchImpl(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      throw new WebsearchError("timeout", `request timed out after ${ctx.timeoutMs}ms`, {
        provider: ctx.provider,
      });
    }
    if (ctx.signal?.aborted) {
      throw new WebsearchError("network", "request aborted", { provider: ctx.provider });
    }
    const message = scrub(error instanceof Error ? error.message : String(error), ctx.secret);
    throw new WebsearchError("network", `network error: ${message}`, { provider: ctx.provider });
  } finally {
    clearTimeout(timer);
    if (ctx.signal) ctx.signal.removeEventListener("abort", onCallerAbort);
  }
}

/**
 * Read a response body as text. Reads streamed bodies chunk by chunk so
 * chunked SSE arrives reassembled; enforces MAX_RESPONSE_BYTES.
 */
export async function readBodyText(response: Response, provider?: ProviderId): Promise<string> {
  const body = (response as { body?: unknown }).body as
    | { getReader?: () => ReadableStreamDefaultReader<Uint8Array> }
    | null
    | undefined;
  let text: string;
  if (body && typeof body.getReader === "function") {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const chunks: string[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_RESPONSE_BYTES) {
          throw new WebsearchError("parse", `response exceeded ${MAX_RESPONSE_BYTES} bytes`, {
            provider,
          });
        }
        chunks.push(decoder.decode(value, { stream: true }));
      }
    }
    chunks.push(decoder.decode());
    text = chunks.join("");
  } else {
    text = await response.text();
    if (new TextEncoder().encode(text).byteLength > MAX_RESPONSE_BYTES) {
      throw new WebsearchError("parse", `response exceeded ${MAX_RESPONSE_BYTES} bytes`, {
        provider,
      });
    }
  }
  return text;
}

/** Throw a typed error for a non-ok response, using a short scrubbed body snippet. */
export function throwForStatus(
  status: number,
  bodyText: string,
  ctx: HttpCtx,
  label: string,
): never {
  const kind = classifyStatus(status);
  const snippet = scrub(bodyText.trim().slice(0, 160), ctx.secret);
  const message =
    kind === "rate-limit"
      ? `${label} rate limited (HTTP ${status})${snippet ? `: ${snippet}` : ""}`
      : kind === "auth"
        ? `${label} authentication failed (HTTP ${status})`
        : `${label} request failed (HTTP ${status})${snippet ? `: ${snippet}` : ""}`;
  throw new WebsearchError(kind, message, { provider: ctx.provider, status });
}

export async function postText(
  ctx: HttpCtx,
  label: string,
  url: string,
  body: unknown,
  headers: Record<string, string>,
): Promise<string> {
  const response = await fetchWithTimeout(ctx, url, {
    method: "POST",
    headers: {
      accept: "application/json, text/event-stream",
      "content-type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  const text = await readBodyText(response, ctx.provider);
  if (!response.ok) throwForStatus(response.status, text, ctx, label);
  return text;
}

export async function getText(
  ctx: HttpCtx,
  label: string,
  url: string,
  headers: Record<string, string>,
): Promise<string> {
  const response = await fetchWithTimeout(ctx, url, {
    method: "GET",
    headers: { accept: "application/json", ...headers },
  });
  const text = await readBodyText(response, ctx.provider);
  if (!response.ok) throwForStatus(response.status, text, ctx, label);
  return text;
}

export function parseJsonText<T>(text: string, ctx: HttpCtx, label: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new WebsearchError("parse", `${label} returned unreadable JSON`, {
      provider: ctx.provider,
    });
  }
}
