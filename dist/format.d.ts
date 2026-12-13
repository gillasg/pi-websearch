import type { SearchOutcome } from "./types.js";
/**
 * Format results as numbered markdown with linked titles and a provider
 * footer. maxChars truncates at whole-result boundaries when possible (it
 * never cuts inside a markdown link target); a single oversized first result
 * is cut in its snippet text instead.
 */
export declare function formatResults(query: string, outcome: SearchOutcome, maxChars?: number): string;
