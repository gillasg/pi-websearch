export const PROVIDER_IDS = [
    "exa",
    "tavily",
    "firecrawl",
    "parallel",
    "tinyfish",
    "brave",
];
/** Keyed providers in deterministic fallback order (exa is always the last resort). */
export const FALLBACK_ORDER = [
    "tavily",
    "firecrawl",
    "parallel",
    "tinyfish",
    "brave",
];
