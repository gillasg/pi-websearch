export interface CapturedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
  rawBody: string;
}

export type FetchHandler = (
  call: CapturedCall,
  index: number,
) => Response | Promise<Response>;

export function makeFetch(handler: FetchHandler): { fetchImpl: typeof fetch; calls: CapturedCall[] } {
  const calls: CapturedCall[] = [];
  const fetchImpl = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const rawBody = typeof init?.body === "string" ? init.body : "";
    let body: unknown;
    try {
      body = rawBody ? JSON.parse(rawBody) : undefined;
    } catch {
      body = rawBody;
    }
    const headers: Record<string, string> = {};
    const h = (init?.headers ?? {}) as Record<string, string>;
    for (const [k, v] of Object.entries(h)) headers[k.toLowerCase()] = String(v);
    const call: CapturedCall = { url, method: init?.method ?? "GET", headers, body, rawBody };
    calls.push(call);
    return handler(call, calls.length - 1);
  }) as typeof fetch;
  return { fetchImpl, calls };
}

export function jsonResponse(payload: unknown, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  return new Response(JSON.stringify(payload), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
}

export function mcpResultResponse(result: unknown): Response {
  return jsonResponse({ jsonrpc: "2.0", id: 1, result });
}

export function mcpTextResponse(text: string): Response {
  return mcpResultResponse({ content: [{ type: "text", text }] });
}

export function exaText(blocks: { url: string; title?: string; published?: string; content?: string }[]): string {
  return blocks
    .map((b) =>
      [
        b.title ? `Title: ${b.title}` : "Title: N/A",
        `URL: ${b.url}`,
        `Published: ${b.published ?? "N/A"}`,
        `Highlights:\n${b.content ?? ""}`,
      ].join("\n"),
    )
    .join("\n\n---\n\n");
}
