import { type HttpCtx } from "./http.js";
export interface McpCallResult {
    text: string;
    structured?: unknown;
}
type Extracted = {
    result: Record<string, unknown>;
} | {
    error: Error;
} | undefined;
/** Payloads from an SSE body: `data:` lines grouped per event, plus bare data lines. */
export declare function ssePayloads(body: string): string[];
/**
 * Extract the JSON-RPC result from a plain-JSON body or an SSE body.
 * Tolerates chunked arrival (events split across reads are reassembled by
 * readBodyText before this runs) and a trailing partial event at EOF, which
 * the bare `data:` line scan still picks up.
 */
export declare function extractMcpResult(body: string): Extracted;
/** Call one MCP tool over streamable HTTP (tools/call) and return text + structuredContent. */
export declare function callMcpTool(ctx: HttpCtx, url: string, tool: string, args: Record<string, unknown>, headers?: Record<string, string>): Promise<McpCallResult>;
export {};
