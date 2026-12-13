export const PROVIDER_ENV = {
    exa: "EXA_API_KEY",
    tavily: "TAVILY_API_KEY",
    firecrawl: "FIRECRAWL_API_KEY",
    parallel: "PARALLEL_API_KEY",
    tinyfish: "TINYFISH_API_KEY",
    brave: "BRAVE_API_KEY",
};
export function numResultsOr(params, fallback) {
    const n = params.numResults;
    return typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}
