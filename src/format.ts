import type { SearchOutcome } from "./types.js";

function footer(outcome: SearchOutcome): string {
  const n = outcome.results.length;
  return `Searched with ${outcome.provider} · ${n} result${n === 1 ? "" : "s"}`;
}

function block(index: number, result: SearchOutcome["results"][number]): string {
  const title = result.title?.trim() || result.url;
  const lines = [`${index + 1}. [${title}](${result.url})`];
  if (result.snippet?.trim()) {
    for (const line of result.snippet.trim().split("\n")) lines.push(`   ${line}`);
  }
  return lines.join("\n");
}

/**
 * Format results as numbered markdown with linked titles and a provider
 * footer. maxChars truncates at whole-result boundaries when possible (it
 * never cuts inside a markdown link target); a single oversized first result
 * is cut in its snippet text instead.
 */
export function formatResults(query: string, outcome: SearchOutcome, maxChars?: number): string {
  const foot = footer(outcome);
  if (outcome.results.length === 0) {
    const text = `No search results found for "${query}". Please try a different query.\n\n${foot}`;
    return maxChars && text.length > maxChars ? text.slice(0, maxChars) : text;
  }

  const blocks = outcome.results.map((result, i) => block(i, result));
  const full = `${blocks.join("\n\n")}\n\n${foot}`;
  if (!maxChars || full.length <= maxChars) return full;

  const kept: string[] = [];
  let used = foot.length + 2;
  for (const b of blocks) {
    const extra = b.length + (kept.length ? 2 : 0);
    if (used + extra > maxChars) break;
    kept.push(b);
    used += extra;
  }
  if (kept.length) return `${kept.join("\n\n")}\n\n${foot}`;

  // One block alone is too long: keep the linked title line intact and cut
  // only snippet text, reserving room for the footer.
  const first = blocks[0] as string;
  const budget = Math.max(0, maxChars - (foot.length + 2));
  if (first.length <= budget) return `${first}\n\n${foot}`;
  const newline = first.indexOf("\n");
  const head = newline >= 0 ? first.slice(0, newline) : first;
  if (head.length >= budget) return `${head.slice(0, budget)}\n\n${foot}`.slice(0, maxChars);
  const snippet = first.slice(newline + 1, newline + 1 + (budget - head.length - 1));
  return `${head}\n${snippet}\n\n${foot}`;
}
