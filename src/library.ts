/**
 * Library entry: plain websearch() calls with no Pi or TypeBox runtime
 * dependency, for direct import by other tools (e.g. Graft).
 */
export { WebsearchError, classifyStatus } from "./errors.js";
export type { WebsearchErrorKind } from "./errors.js";
export { configuredProviders, resolveSelection } from "./selection.js";
export { websearch } from "./search.js";
export { FALLBACK_ORDER, PROVIDER_IDS } from "./types.js";
export type {
  ExaLivecrawl,
  ExaSearchType,
  ProviderAttempt,
  ProviderId,
  SearchOutcome,
  SearchResult,
  Selection,
  WebsearchOptions,
  WebsearchParams,
} from "./types.js";
