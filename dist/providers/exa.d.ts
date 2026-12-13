import type { SearchResult } from "../types.js";
import { type SearchProvider } from "./provider.js";
export declare const EXA_ENDPOINT = "https://mcp.exa.ai/mcp";
export declare function parseExaResults(text: string): SearchResult[];
export declare const exaProvider: SearchProvider;
