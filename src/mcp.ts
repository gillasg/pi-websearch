import { isRateLimitText, WebsearchError } from "./errors.js";
import { postText, type HttpCtx } from "./http.js";

export interface McpCallResult {
  text: string;
  structured?: unknown;
}

type Extracted = { result: Record<string, unknown> } | { error: Error } | undefined;

function parsePayload(payload: string): Extracted {
  const trimmed = payload.trim();
  if (!trimmed.startsWith("{")) return undefined;
  let message: unknown;
  try {
    message = JSON.parse(trimmed);
  } catch {
    return undefined;
  }
  if (!message || typeof message !== "object" || Array.isArray(message)) return undefined;
  const record = message as Record<string, unknown>;
  // Notifications/requests carry a method and no result; only an id-bearing
  // response (or a bare result object) answers the call. This mirrors
  // OpenCode's extractResult, without requiring the id (Graft's parser).
  if ("method" in record && !("result" in record)) return undefined;
  if (record.error && typeof record.error === "object") {
    const msg = (record.error as Record<string, unknown>).message;
    return { error: new Error(typeof msg === "string" ? msg : "MCP request failed") };
  }
  if (!("result" in record)) return undefined;
  const result = record.result;
  if (!result || typeof result !== "object" || Array.isArray(result)) return undefined;
  return { result: result as Record<string, unknown> };
}

/** Payloads from an SSE body: `data:` lines grouped per event, plus bare data lines. */
export function ssePayloads(body: string): string[] {
  const payloads: string[] = [];
  for (const event of body.split(/\r?\n\r?\n/)) {
    const dataLines = event
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart());
    if (dataLines.length) payloads.push(dataLines.join("\n"));
  }
  if (payloads.length === 0) {
    for (const line of body.split(/\r?\n/)) {
      if (line.startsWith("data:")) payloads.push(line.slice(5).trimStart());
    }
  }
  return payloads;
}

/**
 * Extract the JSON-RPC result from a plain-JSON body or an SSE body.
 * Tolerates chunked arrival (events split across reads are reassembled by
 * readBodyText before this runs) and a trailing partial event at EOF, which
 * the bare `data:` line scan still picks up.
 */
export function extractMcpResult(body: string): Extracted {
  const direct = parsePayload(body);
  if (direct) return direct;
  for (const payload of ssePayloads(body)) {
    const parsed = parsePayload(payload);
    if (parsed) return parsed;
  }
  return undefined;
}

function resultText(result: Record<string, unknown>): string {
  const content = result.content;
  if (!Array.isArray(content)) return "";
  for (const item of content) {
    if (item && typeof item === "object" && typeof (item as Record<string, unknown>).text === "string") {
      return (item as Record<string, unknown>).text as string;
    }
  }
  return "";
}

/** Call one MCP tool over streamable HTTP (tools/call) and return text + structuredContent. */
export async function callMcpTool(
  ctx: HttpCtx,
  url: string,
  tool: string,
  args: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<McpCallResult> {
  const body = await postText(
    ctx,
    tool,
    url,
    { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } },
    headers,
  );
  const extracted = extractMcpResult(body);
  if (!extracted) {
    throw new WebsearchError("parse", `${tool} returned an unreadable response`, {
      provider: ctx.provider,
    });
  }
  if ("error" in extracted) {
    const kind = isRateLimitText(extracted.error.message) ? "rate-limit" : "server";
    throw new WebsearchError(kind, extracted.error.message, { provider: ctx.provider });
  }
  const result = extracted.result;
  const text = resultText(result);
  // MCP servers report failures (e.g. exhausted keyless quota) as HTTP 200
  // with isError. A rate-limit message also counts when it arrives as a
  // normal short reply on a free tier.
  if (result.isError === true || (text.length < 600 && isRateLimitText(text))) {
    const kind = isRateLimitText(text) ? "rate-limit" : "server";
    throw new WebsearchError(kind, text.trim().slice(0, 200) || `${tool} returned an error`, {
      provider: ctx.provider,
    });
  }
  return { text, structured: result.structuredContent };
}
